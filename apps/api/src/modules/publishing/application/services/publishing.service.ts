import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { TogglePublicLinkInput } from '@slotly/contracts';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { ICache } from '../../../../shared/application/interfaces/cache.port.js';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import type { IUnitOfWork } from '../../../../shared/application/interfaces/unit-of-work.port.js';
import {
  AUTH_TOKENS,
  type IInstitutionRepository,
  type IMembershipRepository,
} from '../../../auth/index.js';
import { BlueprintService } from '../../../blueprint/application/services/blueprint.service.js';
import { ProjectsService } from '../../../projects/application/services/projects.service.js';
import { RESOURCES_TOKENS, type IResourceRepository } from '../../../resources/index.js';
import { TimetableService } from '../../../timetables/application/services/timetable.service.js';
import type { TimetableVersionEntity } from '../../../timetables/index.js';
import { TIMETABLES_TOKENS, type ITimetableVersionsStore } from '../../../timetables/index.js';
import {
  PUBLISHING_TOKENS,
  type IEditorCloseNotifier,
  type ILivePublishNotifier,
  type IPublishTransactionStore,
} from '../interfaces/publishing.ports.js';
import { PublishingLiveService } from '../use-cases/publishing-live/publishing-live.service.js';

export interface PublishedCellView {
  sectionId: string;
  sectionName: string;
  day: string;
  period: number;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  facultyId: string;
  facultyName: string;
  roomId: string;
  roomName: string;
  locked: boolean;
}

@Injectable()
export class PublishingService {
  constructor(
    @Inject(PUBLISHING_TOKENS.TX_STORE) private readonly txStore: IPublishTransactionStore,
    @Inject(TIMETABLES_TOKENS.VERSIONS_REPO)
    private readonly versions: ITimetableVersionsStore,
    @Inject(TimetableService) private readonly timetables: TimetableService,
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly resources: IResourceRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AUTH_TOKENS.INSTITUTION_REPO) private readonly institutions: IInstitutionRepository,
    @Inject(PUBLISHING_TOKENS.EDITOR_CLOSER) private readonly editorGateway: IEditorCloseNotifier,
    @Inject(PUBLISHING_TOKENS.LIVE_NOTIFIER) private readonly liveGateway: ILivePublishNotifier,
    @Inject(CORE_TOKENS.UOW) private readonly uow: IUnitOfWork,
    @Inject(CORE_TOKENS.CACHE) private readonly cache: ICache,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(PublishingLiveService) private readonly liveService: PublishingLiveService,
  ) {}

  async publishVersion(
    institutionId: string,
    actorId: string,
    actorName: string,
    projectId: string,
    versionId: string,
  ) {
    const version = await this.versions.findById(institutionId, versionId);
    if (!version || version.projectId !== projectId) {
      throw new NotFoundException('Timetable version not found');
    }
    if (version.status === 'Published') {
      throw new BadRequestException('This version is already published.');
    }
    if (version.status === 'Archived') {
      throw new BadRequestException('Archived versions must be restored to a draft before publishing.');
    }

    const check = await this.timetables.finalValidation(institutionId, versionId);
    if (!check.valid || check.errors > 0) {
      throw new BadRequestException({
        code: 'FINAL_VALIDATION_FAILED',
        message: 'Cannot publish while blocking errors remain.',
      });
    }

    const prevPublished = await this.versions.findPublished(institutionId, projectId);
    const now = this.clock.now();

    await this.uow.runInTransaction(async () => {
      await this.txStore.commitPublish({
        institutionId,
        projectId,
        versionId,
        prevPublishedId: prevPublished?._id ?? null,
        actorId,
        actorName,
        now,
      });
    });

    // Build versioned projections in cache BEFORE swapping current pointer (no cache miss)
    await this.warmVersionProjections(institutionId, projectId, {
      ...version,
      status: 'Published',
      publishedAt: now,
      publishedBy: actorId,
      publishedByName: actorName,
    });

    // Close any open /editor sockets for this project's draft
    this.editorGateway.emitClosed(versionId, 'published');
    const latestDraft = await this.versions.findLatestDraft(institutionId, projectId);
    if (latestDraft) {
      this.editorGateway.emitClosed(latestDraft._id, 'published');
    }

    // Notify /live subscribers
    this.liveGateway.emitPublished(institutionId, projectId, version.versionNumber);

    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'timetable.published',
      targetType: 'timetable_version',
      targetId: versionId,
      metadata: {
        projectId,
        versionNumber: version.versionNumber,
        replacedVersionId: prevPublished?._id ?? null,
      },
    });

    const mems = await this.institutions.findMembershipsByInstitution(institutionId);
    const facultyCount = mems.filter((m) => m.role === 'FACULTY' && m.status === 'ACTIVE').length;
    const studentCount = mems.filter((m) => m.role === 'STUDENT' && m.status === 'ACTIVE').length;
    const viewerCount = mems.filter((m) => m.role === 'VIEWER' && m.status === 'ACTIVE').length;

    return {
      version: await this.versions.findById(institutionId, versionId),
      replacedVersionLabel: prevPublished ? `v${prevPublished.versionNumber} (archived)` : null,
      notifiedCounts: {
        faculty: facultyCount,
        students: studentCount,
        viewers: viewerCount,
      },
    };
  }

  private async warmVersionProjections(
    institutionId: string,
    projectId: string,
    version: TimetableVersionEntity,
  ): Promise<void> {
    const { project, snapshot } = await this.projects.getProject(institutionId, projectId);
    const bp = await this.blueprint.getBlueprint(institutionId, project.blueprintId);
    const secMap = new Map(bp.state.sections.map((s) => [s.sectionId, s.name]));
    const subMap = new Map((snapshot?.resources.subjects ?? []).map((s) => [s.id, s]));
    const facMap = new Map((snapshot?.resources.faculty ?? []).map((f) => [f.id, f.name]));
    const roomMap = new Map((snapshot?.resources.rooms ?? []).map((r) => [r.id, r.name]));

    const views: PublishedCellView[] = version.cells.map((c) => {
      const sub = subMap.get(c.subjectId);
      return {
        sectionId: c.sectionId,
        sectionName: secMap.get(c.sectionId) ?? c.sectionId,
        day: c.day,
        period: c.period,
        subjectId: c.subjectId,
        subjectName: sub?.name ?? c.subjectId,
        subjectCode: sub?.code ?? c.subjectId,
        facultyId: c.facultyId,
        facultyName: facMap.get(c.facultyId) ?? c.facultyId,
        roomId: c.roomId,
        roomName: roomMap.get(c.roomId) ?? c.roomId,
        locked: c.locked,
      };
    });

    const vTag = `v${version.versionNumber}`;
    const bySec = new Map<string, PublishedCellView[]>();
    const byFac = new Map<string, PublishedCellView[]>();
    const byRoom = new Map<string, PublishedCellView[]>();

    for (const v of views) {
      const sArr = bySec.get(v.sectionId) ?? [];
      sArr.push(v);
      bySec.set(v.sectionId, sArr);

      const fArr = byFac.get(v.facultyId) ?? [];
      fArr.push(v);
      byFac.set(v.facultyId, fArr);

      const rArr = byRoom.get(v.roomId) ?? [];
      rArr.push(v);
      byRoom.set(v.roomId, rArr);
    }

    const ttl = 86400;
    for (const [secId, list] of bySec) {
      await this.cache.upsert(`pub:${projectId}:${vTag}:section:${secId}`, list, 0, ttl);
    }
    for (const [facId, list] of byFac) {
      await this.cache.upsert(`pub:${projectId}:${vTag}:faculty:${facId}`, list, 0, ttl);
    }
    for (const [roomId, list] of byRoom) {
      await this.cache.upsert(`pub:${projectId}:${vTag}:room:${roomId}`, list, 0, ttl);
    }
    await this.cache.upsert(
      `pub:${projectId}:${vTag}:meta`,
      {
        projectId,
        projectName: project.name,
        term: project.term,
        versionId: version._id,
        versionNumber: version.versionNumber,
        label: version.label,
        publishedAt: version.publishedAt,
      },
      0,
      ttl,
    );

    // Atomic pointer swap
    await this.cache.upsert(`pub:${projectId}:current`, vTag, 0, ttl);
  }

  async togglePublicLink(
    institutionId: string,
    actorId: string,
    projectId: string,
    versionId: string,
    input: TogglePublicLinkInput,
  ) {
    const version = await this.versions.findById(institutionId, versionId);
    if (!version || version.projectId !== projectId) {
      throw new NotFoundException('Timetable version not found');
    }
    if (version.status !== 'Published') {
      throw new BadRequestException('Only published versions can have a public link.');
    }
    const token = input.enabled ? randomBytes(24).toString('base64url') : null;
    await this.versions.updateFields(institutionId, versionId, {
      publicShareEnabled: input.enabled,
      publicShareToken: token,
      publicShareScope: input.scope,
    });
    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: input.enabled ? 'timetable.public_link_enabled' : 'timetable.public_link_revoked',
      targetType: 'timetable_version',
      targetId: versionId,
    });
    return { enabled: input.enabled, token, scope: input.scope };
  }

  getPublicByToken(token: string) {
    return this.liveService.getPublicByToken(token);
  }

  getStudentLive(institutionId: string, userId: string, requestedSectionId?: string) {
    return this.liveService.getStudentLive(
      institutionId,
      userId,
      (instId, projId, pub) => this.warmVersionProjections(instId, projId, pub),
      requestedSectionId,
    );
  }

  getFacultyLive(institutionId: string, userId: string, requestedFacultyId?: string) {
    return this.liveService.getFacultyLive(
      institutionId,
      userId,
      (instId, projId, pub) => this.warmVersionProjections(instId, projId, pub),
      requestedFacultyId,
    );
  }

  getViewerLive(institutionId: string, userId: string, requestedProjectId?: string) {
    return this.liveService.getViewerLive(
      institutionId,
      userId,
      (instId, projId, pub) => this.warmVersionProjections(instId, projId, pub),
      requestedProjectId,
    );
  }
}
