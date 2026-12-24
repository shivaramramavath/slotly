import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  FacultyCheckIdResponse,
  QualificationRemovalImpact,
  QualifiedSubjectSummary,
  SubjectPickerQuery,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import { EVENT_BUS_PORT, type IEventBus } from '../../../../../shared/application/interfaces/event-bus.port.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import type { FacultyResource, SubjectResource } from '../../../domain/entities.js';
import {
  RESOURCES_TOKENS,
  type IResourceCache,
  type IResourceRepository,
  type IResourceUsageProvider,
} from '../../interfaces/resources.ports.js';

@Injectable()
export class ResourceQualificationService {
  constructor(
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly repo: IResourceRepository,
    @Inject(RESOURCES_TOKENS.RESOURCE_CACHE) private readonly cache: IResourceCache,
    @Inject(RESOURCES_TOKENS.USAGE_PROVIDER) private readonly usage: IResourceUsageProvider,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(EVENT_BUS_PORT) private readonly eventBus: IEventBus,
  ) {}

  /**
   * Validates that every newly added subject exists, belongs to the institution,
   * and is active (not archived). Existing links to subjects that later became
   * archived are preserved.
   */
  async validateQualifiedSubjectIds(
    institutionId: string,
    requestedIds: string[],
    existingIds: readonly string[] = [],
  ): Promise<string[]> {
    const deduped = Array.from(new Set(requestedIds));
    const existingSet = new Set(existingIds);

    for (const subId of deduped) {
      const sub = await this.repo.findById<SubjectResource>(institutionId, 'subject', subId);
      if (!sub) {
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: `Qualified subject ${subId} does not exist`,
        });
      }
      if (!existingSet.has(subId) && sub.archivedAt !== null) {
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: `Archived subject ${sub.code} (${sub.name}) cannot be added as a qualification`,
        });
      }
    }

    return deduped;
  }

  /**
   * Single-source-of-truth synchronization:
   * Updates derived `eligibleFacultyIds` on every affected SubjectResource
   * when a FacultyResource's `qualifiedSubjectIds` changes.
   */
  async syncSubjectEligibilityFromFaculty(
    institutionId: string,
    facultyId: string,
    prevSubjectIds: readonly string[],
    nextSubjectIds: readonly string[],
  ): Promise<{ added: string[]; removed: string[] }> {
    const prevSet = new Set(prevSubjectIds);
    const nextSet = new Set(nextSubjectIds);

    const added = nextSubjectIds.filter((id) => !prevSet.has(id));
    const removed = prevSubjectIds.filter((id) => !nextSet.has(id));

    for (const subId of added) {
      const sub = await this.repo.findById<SubjectResource>(institutionId, 'subject', subId);
      if (!sub) continue;
      if (!sub.eligibleFacultyIds.includes(facultyId)) {
        const nextEligible = [...sub.eligibleFacultyIds, facultyId];
        const updated = await this.repo.updateWithVersion<SubjectResource>(
          institutionId,
          'subject',
          subId,
          sub.v,
          { eligibleFacultyIds: nextEligible },
        );
        if (updated) {
          await this.cache.syncAfterWrite(institutionId, 'subject', updated, sub.v);
        }
      }
    }

    for (const subId of removed) {
      const sub = await this.repo.findById<SubjectResource>(institutionId, 'subject', subId);
      if (!sub) continue;
      if (sub.eligibleFacultyIds.includes(facultyId)) {
        const nextEligible = sub.eligibleFacultyIds.filter((id) => id !== facultyId);
        const updated = await this.repo.updateWithVersion<SubjectResource>(
          institutionId,
          'subject',
          subId,
          sub.v,
          { eligibleFacultyIds: nextEligible },
        );
        if (updated) {
          await this.cache.syncAfterWrite(institutionId, 'subject', updated, sub.v);
        }
      }
    }

    return { added, removed };
  }

  /**
   * Reverse synchronization when `eligibleFacultyIds` is updated on a Subject:
   * updates canonical `qualifiedSubjectIds` on each affected FacultyResource.
   */
  async syncFacultyFromSubjectEligibility(
    institutionId: string,
    subjectId: string,
    prevFacultyIds: readonly string[],
    nextFacultyIds: readonly string[],
  ): Promise<void> {
    const prevSet = new Set(prevFacultyIds);
    const nextSet = new Set(nextFacultyIds);

    const addedFacs = nextFacultyIds.filter((id) => !prevSet.has(id));
    const removedFacs = prevFacultyIds.filter((id) => !nextSet.has(id));

    for (const facId of addedFacs) {
      const fac = await this.repo.findById<FacultyResource>(institutionId, 'faculty', facId);
      if (!fac) continue;
      if (!fac.qualifiedSubjectIds.includes(subjectId)) {
        const updated = await this.repo.updateWithVersion<FacultyResource>(
          institutionId,
          'faculty',
          facId,
          fac.v,
          { qualifiedSubjectIds: [...fac.qualifiedSubjectIds, subjectId] },
        );
        if (updated) {
          await this.cache.syncAfterWrite(institutionId, 'faculty', updated, fac.v);
        }
      }
    }

    for (const facId of removedFacs) {
      const fac = await this.repo.findById<FacultyResource>(institutionId, 'faculty', facId);
      if (!fac) continue;
      if (fac.qualifiedSubjectIds.includes(subjectId)) {
        const updated = await this.repo.updateWithVersion<FacultyResource>(
          institutionId,
          'faculty',
          facId,
          fac.v,
          {
            qualifiedSubjectIds: fac.qualifiedSubjectIds.filter((id) => id !== subjectId),
          },
        );
        if (updated) {
          await this.cache.syncAfterWrite(institutionId, 'faculty', updated, fac.v);
        }
      }
    }
  }

  async checkFacultyIdAvailability(
    institutionId: string,
    facultyId: string,
    excludeId?: string,
  ): Promise<FacultyCheckIdResponse> {
    const trimmed = facultyId.trim();
    if (!trimmed) return { available: true };
    const existing = await this.repo.findFacultyByFacultyId(institutionId, trimmed);
    if (!existing || (excludeId && existing._id === excludeId)) {
      return { available: true };
    }
    return {
      available: false,
      usedByName: existing.name,
      usedById: existing._id,
    };
  }

  async getNextFacultyIdSuggestion(institutionId: string): Promise<{ suggestedId: string }> {
    const all = await this.repo.findMany<FacultyResource>(institutionId, 'faculty', {
      includeArchived: true,
    });
    let maxNum = 0;
    let prefix = 'FAC-';
    for (const f of all) {
      const match = /^([A-Za-z-]+?)(\d+)$/.exec(f.facultyId.trim());
      if (match) {
        prefix = match[1]!;
        const n = Number.parseInt(match[2]!, 10);
        if (n > maxNum) maxNum = n;
      }
    }
    const nextNum = String(maxNum + 1).padStart(4, '0');
    return { suggestedId: `${prefix}${nextNum}` };
  }

  async listSubjectsForPicker(institutionId: string, query: SubjectPickerQuery) {
    const result = await this.repo.findManyPaginated<SubjectResource>(institutionId, 'subject', {
      search: query.search,
      department: query.department,
      programScope: query.programScope,
      semester: query.semester,
      type: query.type,
      includeArchived: false,
      sortBy: 'name',
      sortDir: 'asc',
      page: query.page,
      limit: query.limit,
    });

    const items: QualifiedSubjectSummary[] = result.items.map((s) => ({
      id: s._id,
      code: s.code,
      name: s.name,
      department: s.department,
      programScope: s.programScope,
      yearOfStudy: s.yearOfStudy,
      semester: s.semester,
      type: s.type,
      periodsPerWeek: s.periodsPerWeek,
      archived: s.archivedAt !== null,
      eligibleFacultyCount: s.eligibleFacultyIds.length,
    }));

    return {
      items,
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }

  async getFacultyDetail(institutionId: string, facultyId: string) {
    const fac = await this.repo.findById<FacultyResource>(institutionId, 'faculty', facultyId);
    if (!fac) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'faculty not found' });
    }

    const qualifiedSubjects: QualifiedSubjectSummary[] = [];
    for (const subId of fac.qualifiedSubjectIds) {
      const sub = await this.repo.findById<SubjectResource>(institutionId, 'subject', subId);
      if (!sub) continue;
      qualifiedSubjects.push({
        id: sub._id,
        code: sub.code,
        name: sub.name,
        department: sub.department,
        programScope: sub.programScope,
        yearOfStudy: sub.yearOfStudy,
        semester: sub.semester,
        type: sub.type,
        periodsPerWeek: sub.periodsPerWeek,
        archived: sub.archivedAt !== null,
        eligibleFacultyCount: sub.eligibleFacultyIds.length,
      });
    }

    return {
      ...fac,
      qualifiedSubjects,
    };
  }

  async getRemovalImpact(
    institutionId: string,
    facultyId: string,
    removedSubjectIds: string[],
  ): Promise<QualificationRemovalImpact> {
    return this.usage.getQualificationRemovalImpact(institutionId, facultyId, removedSubjectIds);
  }

  async updateQualifications(
    principal: AuthPrincipal,
    institutionId: string,
    facultyId: string,
    nextSubjectIds: string[],
    expectedV?: number,
  ) {
    const current = await this.repo.findById<FacultyResource>(institutionId, 'faculty', facultyId);
    if (!current) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'faculty not found' });
    }

    const validatedIds = await this.validateQualifiedSubjectIds(
      institutionId,
      nextSubjectIds,
      current.qualifiedSubjectIds,
    );

    const ver = expectedV ?? current.v;
    const updated = await this.repo.updateWithVersion<FacultyResource>(
      institutionId,
      'faculty',
      facultyId,
      ver,
      { qualifiedSubjectIds: validatedIds },
    );
    if (!updated) {
      throw new ConflictException({
        code: 'STALE_REV',
        message: 'Faculty record was modified concurrently; please reload.',
      });
    }

    await this.cache.syncAfterWrite(institutionId, 'faculty', updated, ver);

    const { added, removed } = await this.syncSubjectEligibilityFromFaculty(
      institutionId,
      facultyId,
      current.qualifiedSubjectIds,
      validatedIds,
    );

    if (removed.length > 0) {
      const impact = await this.usage.getQualificationRemovalImpact(
        institutionId,
        facultyId,
        removed,
      );
      await this.usage.markDraftsForQualificationReview(
        institutionId,
        impact.affectedDrafts.map((d) => d.projectId),
      );
    }

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'FACULTY_QUALIFICATIONS_UPDATED',
      targetType: 'Faculty',
      targetId: facultyId,
      metadata: { addedSubjectIds: added, removedSubjectIds: removed },
    });

    await this.eventBus.publish({
      type: 'resource.faculty.qualifications_updated',
      institutionId,
      occurredAt: new Date(),
      payload: { facultyId, added, removed },
    });

    return this.getFacultyDetail(institutionId, facultyId);
  }
}
