import { Inject, Injectable } from '@nestjs/common';
import type { ICache } from '../../../../../shared/application/interfaces/cache.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import {
  DomainForbiddenError,
  DomainNotFoundError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import { AUTH_TOKENS, type IMembershipRepository } from '../../../../auth/index.js';
import { BlueprintService } from '../../../../blueprint/application/services/blueprint.service.js';
import { ProjectsService } from '../../../../projects/application/services/projects.service.js';
import type { FacultyResource } from '../../../../resources/index.js';
import { RESOURCES_TOKENS, type IResourceRepository } from '../../../../resources/index.js';
import {
  TIMETABLES_TOKENS,
  type ITimetableVersionsStore,
} from '../../../../timetables/index.js';
import type { PublishedCellView } from '../../services/publishing.service.js';

@Injectable()
export class PublishingLiveService {
  constructor(
    @Inject(TIMETABLES_TOKENS.VERSIONS_REPO) private readonly versions: ITimetableVersionsStore,
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly resources: IResourceRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(CORE_TOKENS.CACHE) private readonly cache: ICache,
  ) {}

  async getPublicByToken(token: string) {
    const version = await this.versions.findByPublicToken(token);
    if (!version) throw new DomainNotFoundError('Public timetable link not found or revoked');
    const { project } = await this.projects.getProject(version.institutionId, version.projectId);
    return {
      projectName: project.name,
      term: project.term,
      versionLabel: version.label,
      versionNumber: version.versionNumber,
      cells: version.cells,
    };
  }

  async getStudentLive(
    institutionId: string,
    userId: string,
    warmProjections: (instId: string, projId: string, pub: NonNullable<Awaited<ReturnType<ITimetableVersionsStore['findPublished']>>>) => Promise<void>,
    requestedSectionId?: string,
  ) {
    const mem = await this.memberships.findByUserAndInstitution(institutionId, userId);
    const scope = (mem?.scope ?? {}) as { sectionIds?: string[] };
    const ownSectionId = scope.sectionIds?.[0] ?? null;
    if (requestedSectionId && ownSectionId && requestedSectionId !== ownSectionId) {
      throw new DomainForbiddenError('Students can only view their own section timetable.');
    }

    const publishedProjects = await this.projects.listProjects(institutionId, { status: 'PUBLISHED' });
    const results: Array<{
      projectId: string;
      projectName: string;
      term: string;
      versionNumber: number;
      cells: PublishedCellView[];
    }> = [];

    for (const proj of publishedProjects) {
      const pub = await this.versions.findPublished(institutionId, proj._id);
      if (!pub) continue;
      const bp = await this.blueprint.getBlueprint(institutionId, proj.blueprintId);
      const targetSecId = ownSectionId ?? bp.state.sections[0]?.sectionId;
      if (!targetSecId) continue;

      const ptr = await this.cache.get<string>(`pub:${proj._id}:current`);
      let cells: PublishedCellView[] | undefined;
      if (ptr?.value) {
        const cached = await this.cache.get<PublishedCellView[]>(
          `pub:${proj._id}:${ptr.value}:section:${targetSecId}`,
        );
        cells = cached?.value;
      }
      if (!cells) {
        await warmProjections(institutionId, proj._id, pub);
        const reloaded = await this.cache.get<PublishedCellView[]>(
          `pub:${proj._id}:v${pub.versionNumber}:section:${targetSecId}`,
        );
        cells = reloaded?.value ?? [];
      }
      results.push({
        projectId: proj._id,
        projectName: proj.name,
        term: proj.term,
        versionNumber: pub.versionNumber,
        cells,
      });
    }

    return { sectionId: ownSectionId, projects: results };
  }

  async getFacultyLive(
    institutionId: string,
    userId: string,
    warmProjections: (instId: string, projId: string, pub: NonNullable<Awaited<ReturnType<ITimetableVersionsStore['findPublished']>>>) => Promise<void>,
    requestedFacultyId?: string,
  ) {
    const allFac = await this.resources.findMany<FacultyResource>(institutionId, 'faculty', {
      includeArchived: false,
    });
    const ownFac = allFac.find((f) => f.loginUserId === userId) ?? null;
    if (requestedFacultyId && ownFac && requestedFacultyId !== ownFac._id) {
      throw new DomainForbiddenError('Faculty can only view their own classes.');
    }

    const publishedProjects = await this.projects.listProjects(institutionId, { status: 'PUBLISHED' });
    const allCells: PublishedCellView[] = [];
    let latestVersion = 0;

    for (const proj of publishedProjects) {
      const pub = await this.versions.findPublished(institutionId, proj._id);
      if (!pub) continue;
      latestVersion = Math.max(latestVersion, pub.versionNumber);
      const facId = ownFac?._id;
      if (!facId) continue;

      const ptr = await this.cache.get<string>(`pub:${proj._id}:current`);
      let cells: PublishedCellView[] | undefined;
      if (ptr?.value) {
        const cached = await this.cache.get<PublishedCellView[]>(
          `pub:${proj._id}:${ptr.value}:faculty:${facId}`,
        );
        cells = cached?.value;
      }
      if (!cells) {
        await warmProjections(institutionId, proj._id, pub);
        const reloaded = await this.cache.get<PublishedCellView[]>(
          `pub:${proj._id}:v${pub.versionNumber}:faculty:${facId}`,
        );
        cells = reloaded?.value ?? [];
      }
      allCells.push(...cells);
    }

    return {
      facultyId: ownFac?._id ?? null,
      facultyName: ownFac?.name ?? null,
      maxPeriods: ownFac?.workload.maxPeriods ?? 20,
      versionNumber: latestVersion,
      cells: allCells,
    };
  }

  async getViewerLive(
    institutionId: string,
    userId: string,
    warmProjections: (instId: string, projId: string, pub: NonNullable<Awaited<ReturnType<ITimetableVersionsStore['findPublished']>>>) => Promise<void>,
    requestedProjectId?: string,
  ) {
    const mem = await this.memberships.findByUserAndInstitution(institutionId, userId);
    const scope = (mem?.scope ?? {}) as { departmentIds?: string[]; sectionIds?: string[] };
    const allowedDepts = scope.departmentIds ?? [];
    const allowedSecs = scope.sectionIds ?? [];

    const publishedProjects = await this.projects.listProjects(institutionId, { status: 'PUBLISHED' });
    if (requestedProjectId) {
      const found = publishedProjects.find((p) => p._id === requestedProjectId);
      if (!found) {
        throw new DomainForbiddenError('Viewers can only access published shared timetables.');
      }
    }

    const visible: Array<{
      projectId: string;
      projectName: string;
      term: string;
      versionId: string;
      versionNumber: number;
      cells: PublishedCellView[];
    }> = [];

    for (const proj of publishedProjects) {
      if (requestedProjectId && proj._id !== requestedProjectId) continue;
      if (allowedDepts.length > 0 && proj.department && !allowedDepts.includes(proj.department)) {
        continue;
      }
      const pub = await this.versions.findPublished(institutionId, proj._id);
      if (!pub) continue;
      await warmProjections(institutionId, proj._id, pub);
      const bp = await this.blueprint.getBlueprint(institutionId, proj.blueprintId);
      const secIds =
        allowedSecs.length > 0
          ? allowedSecs
          : bp.state.sections.map((s) => s.sectionId);
      const cells: PublishedCellView[] = [];
      for (const sid of secIds) {
        const cached = await this.cache.get<PublishedCellView[]>(
          `pub:${proj._id}:v${pub.versionNumber}:section:${sid}`,
        );
        if (cached?.value) cells.push(...cached.value);
      }
      visible.push({
        projectId: proj._id,
        projectName: proj.name,
        term: proj.term,
        versionId: pub._id,
        versionNumber: pub.versionNumber,
        cells,
      });
    }

    return { projects: visible };
  }
}
