import type { ResourceKind } from '@slotly/contracts';
import type { Collection, Db, Filter, OptionalUnlessRequiredId } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import { TenantRequiredError } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import type {
  AnyResource,
  FacultyResource,
  RoomResource,
  SubjectResource,
} from '../../../domain/entities.js';
import type {
  IResourceRepository,
  IResourceUsageProvider,
  PaginatedResourcesResult,
  ResourceChangeNoticeDto,
  ResourceListFilter,
} from '../../../application/interfaces/resources.ports.js';
import type { ResourceUsageItem } from '../../../domain/entities.js';

const COLLECTION_BY_KIND: Record<ResourceKind, string> = {
  faculty: 'resources_faculty',
  subject: 'resources_subjects',
  room: 'resources_rooms',
};

function requireTenant(institutionId: string, op: string): void {
  if (!institutionId || institutionId.trim() === '') {
    throw new TenantRequiredError(op);
  }
}

export class MongoResourceRepository implements IResourceRepository {
  constructor(
    private readonly db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {}

  private col<T extends AnyResource>(kind: ResourceKind): Collection<T> {
    return this.db.collection<T>(COLLECTION_BY_KIND[kind]);
  }

  async findById<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    id: string,
  ): Promise<T | null> {
    requireTenant(institutionId, 'findById');
    return (await this.col<T>(kind).findOne({
      institutionId,
      _id: id,
      deletedAt: null,
    } as Filter<T>)) as T | null;
  }

  async findMany<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    filter: ResourceListFilter = {},
  ): Promise<T[]> {
    requireTenant(institutionId, 'findMany');
    const query: Record<string, unknown> = {
      institutionId,
      deletedAt: null,
    };
    if (!filter.includeArchived) {
      query.archivedAt = null;
    }
    if (filter.department) query.department = filter.department;
    if (filter.programScope) query.programScope = filter.programScope;
    if (filter.semester) query.semester = filter.semester;
    if (filter.type) query.type = filter.type;
    if (filter.building) query.building = filter.building;
    if (filter.ownerDepartment) query.ownerDepartment = filter.ownerDepartment;

    const list = (await this.col<T>(kind).find(query as Filter<T>).toArray()) as T[];
    if (!filter.search) return list;

    const s = filter.search.toLowerCase();
    return list.filter((item) => {
      const rec = item as unknown as Record<string, unknown>;
      return (
        String(rec.name ?? '').toLowerCase().includes(s) ||
        String(rec.facultyId ?? '').toLowerCase().includes(s) ||
        String(rec.code ?? '').toLowerCase().includes(s) ||
        String(rec.number ?? '').toLowerCase().includes(s) ||
        String(rec.email ?? '').toLowerCase().includes(s)
      );
    });
  }

  async countByKind(institutionId: string) {
    requireTenant(institutionId, 'countByKind');
    const [faculty, subjects, rooms] = await Promise.all([
      this.col<FacultyResource>('faculty').countDocuments({
        institutionId,
        deletedAt: null,
        archivedAt: null,
      }),
      this.col<SubjectResource>('subject').countDocuments({
        institutionId,
        deletedAt: null,
        archivedAt: null,
      }),
      this.col<RoomResource>('room').countDocuments({
        institutionId,
        deletedAt: null,
        archivedAt: null,
      }),
    ]);
    return { faculty, subjects, rooms };
  }

  async findFacultyByFacultyId(
    institutionId: string,
    facultyId: string,
  ): Promise<FacultyResource | null> {
    requireTenant(institutionId, 'findFacultyByFacultyId');
    return this.col<FacultyResource>('faculty').findOne({
      institutionId,
      facultyId,
      deletedAt: null,
    });
  }

  async findFacultyByEmail(
    institutionId: string,
    email: string,
  ): Promise<FacultyResource | null> {
    requireTenant(institutionId, 'findFacultyByEmail');
    return this.col<FacultyResource>('faculty').findOne({
      institutionId,
      email: email.trim().toLowerCase(),
      deletedAt: null,
    });
  }

  async findSubjectByCodeScope(
    institutionId: string,
    code: string,
    programScope: string,
    semester: string,
  ): Promise<SubjectResource | null> {
    requireTenant(institutionId, 'findSubjectByCodeScope');
    return this.col<SubjectResource>('subject').findOne({
      institutionId,
      code,
      programScope,
      semester,
      deletedAt: null,
    });
  }

  async findRoomByBuildingNumber(
    institutionId: string,
    building: string,
    number: string,
  ): Promise<RoomResource | null> {
    requireTenant(institutionId, 'findRoomByBuildingNumber');
    return this.col<RoomResource>('room').findOne({
      institutionId,
      building,
      number,
      deletedAt: null,
    });
  }

  async findRoomByFixedSection(
    institutionId: string,
    sectionId: string,
  ): Promise<RoomResource | null> {
    requireTenant(institutionId, 'findRoomByFixedSection');
    return this.col<RoomResource>('room').findOne({
      institutionId,
      fixedForSectionId: sectionId,
      archivedAt: null,
      deletedAt: null,
    });
  }

  async insert<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    doc: Omit<T, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<T> {
    requireTenant(institutionId, 'insert');
    const now = this.clock.now();
    const entity = {
      ...doc,
      _id: this.idGen.nextId(),
      institutionId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    } as T;
    await this.col<T>(kind).insertOne(entity as OptionalUnlessRequiredId<T>);
    return entity;
  }

  async updateWithVersion<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    id: string,
    expectedV: number,
    patch: Partial<Omit<T, '_id' | 'institutionId' | 'v'>>,
  ): Promise<T | null> {
    requireTenant(institutionId, 'updateWithVersion');
    const res = await this.col<T>(kind).findOneAndUpdate(
      {
        institutionId,
        _id: id,
        v: expectedV,
        deletedAt: null,
      } as Filter<T>,
      {
        $set: { ...patch, updatedAt: this.clock.now() },
        $inc: { v: 1 },
      } as never,
      { returnDocument: 'after' },
    );
    return res as T | null;
  }

  async findManyPaginated<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    filter: ResourceListFilter = {},
  ): Promise<PaginatedResourcesResult<T>> {
    requireTenant(institutionId, 'findManyPaginated');
    const query: Record<string, unknown> = {
      institutionId,
      deletedAt: null,
    };
    if (filter.status === 'archived') {
      query.archivedAt = { $ne: null };
    } else if (filter.status === 'all' || filter.includeArchived) {
      // include both active and archived
    } else {
      query.archivedAt = null;
    }
    if (filter.department) {
      if (kind === 'room') {
        query.ownerDepartment = filter.department;
      } else {
        query.department = filter.department;
      }
    }
    if (filter.programScope) query.programScope = filter.programScope;
    if (filter.semester) query.semester = filter.semester;
    if (filter.type) query.type = filter.type;
    if (filter.building) query.building = filter.building;
    if (filter.ownerDepartment) query.ownerDepartment = filter.ownerDepartment;

    const allMatched = (await this.col<T>(kind).find(query as Filter<T>).toArray()) as T[];
    const s = filter.search?.trim().toLowerCase();
    let filtered = s
      ? allMatched.filter((item) => {
          const rec = item as unknown as Record<string, unknown>;
          return (
            String(rec.name ?? '').toLowerCase().includes(s) ||
            String(rec.facultyId ?? '').toLowerCase().includes(s) ||
            String(rec.code ?? '').toLowerCase().includes(s) ||
            String(rec.number ?? '').toLowerCase().includes(s) ||
            String(rec.email ?? '').toLowerCase().includes(s) ||
            String(rec.building ?? '').toLowerCase().includes(s)
          );
        })
      : allMatched;

    const sortDir = filter.sortDir === 'desc' ? -1 : 1;
    const sortBy = filter.sortBy ?? 'name';
    filtered = [...filtered].sort((a, b) => {
      const ra = a as unknown as Record<string, unknown>;
      const rb = b as unknown as Record<string, unknown>;
      const va =
        sortBy === 'department'
          ? String(ra.department ?? ra.ownerDepartment ?? '')
          : sortBy === 'capacity'
            ? Number(ra.capacity ?? 0)
            : sortBy === 'periodsPerWeek'
              ? Number(ra.periodsPerWeek ?? 0)
              : sortBy === 'createdAt'
                ? new Date(String(ra.createdAt ?? 0)).getTime()
                : String(ra.name ?? '');
      const vb =
        sortBy === 'department'
          ? String(rb.department ?? rb.ownerDepartment ?? '')
          : sortBy === 'capacity'
            ? Number(rb.capacity ?? 0)
            : sortBy === 'periodsPerWeek'
              ? Number(rb.periodsPerWeek ?? 0)
              : sortBy === 'createdAt'
                ? new Date(String(rb.createdAt ?? 0)).getTime()
                : String(rb.name ?? '');
      if (va < vb) return -1 * sortDir;
      if (va > vb) return 1 * sortDir;
      return 0;
    });

    const page = Math.max(1, filter.page ?? 1);
    const limit = Math.max(1, Math.min(100, filter.limit ?? 25));
    const start = (page - 1) * limit;
    return {
      items: filtered.slice(start, start + limit),
      total: filtered.length,
      page,
      limit,
    };
  }

  async listProjectChangeNotices(institutionId: string): Promise<ResourceChangeNoticeDto[]> {
    requireTenant(institutionId, 'listProjectChangeNotices');
    const projects = await this.db
      .collection('projects')
      .find({
        institutionId,
        deletedAt: null,
        status: { $in: ['DRAFT', 'IN_PROGRESS', 'READY_TO_PUBLISH'] },
        $or: [{ resourceNeedsReview: true }, { defaultsChangedNotice: true }],
      })
      .toArray();
    return projects.map((p) => ({
      projectId: String(p._id),
      projectName: String(p.name ?? 'Untitled project'),
      projectStatus: String(p.status ?? 'DRAFT'),
      reason: p.resourceNeedsReview
        ? 'Resource library or availability changed since snapshot'
        : 'Institution timetable defaults updated',
      updatedAt: p.updatedAt ? new Date(String(p.updatedAt)).toISOString() : new Date().toISOString(),
    }));
  }

  async decideProjectChangeNotice(
    institutionId: string,
    projectId: string,
    decision: 'keep' | 'update',
  ): Promise<boolean> {
    requireTenant(institutionId, 'decideProjectChangeNotice');
    const res = await this.db
      .collection<{ _id: string }>('projects')
      .updateOne(
        { institutionId, _id: projectId, deletedAt: null } as never,
        {
          $set: {
            resourceNeedsReview: false,
            defaultsChangedNotice: false,
            lastSnapshotDecision: decision,
            updatedAt: this.clock.now(),
          },
          $inc: { v: 1 },
        } as never,
      );
    return res.matchedCount === 1;
  }

  async hardDelete(institutionId: string, kind: ResourceKind, id: string): Promise<boolean> {
    requireTenant(institutionId, 'hardDelete');
    const res = await this.col<AnyResource>(kind).deleteOne({
      institutionId,
      _id: id,
    });
    return res.deletedCount === 1;
  }
}

export class MongoResourceUsageProvider implements IResourceUsageProvider {
  constructor(private readonly db: Db) {}

  async getUsage(
    institutionId: string,
    kind: ResourceKind,
    resourceId: string,
  ): Promise<ResourceUsageItem[]> {
    requireTenant(institutionId, 'getUsage');
    const projects = await this.db
      .collection('projects')
      .find({ institutionId, deletedAt: null })
      .toArray();
    const items: ResourceUsageItem[] = [];
    for (const p of projects) {
      const snap = (p.snapshot ?? {}) as Record<string, unknown[]>;
      const listKey =
        kind === 'faculty' ? 'faculty' : kind === 'subject' ? 'subjects' : 'rooms';
      const arr = Array.isArray(snap[listKey]) ? snap[listKey] : [];
      const used = arr.some(
        (entry) =>
          typeof entry === 'object' &&
          entry !== null &&
          String((entry as Record<string, unknown>)._id) === resourceId,
      );
      if (used) {
        items.push({
          projectId: String(p._id),
          projectName: String(p.name ?? 'Project'),
          projectStatus: String(p.status ?? 'DRAFT') as ResourceUsageItem['projectStatus'],
          term: String(p.term ?? ''),
          periodsPerWeek: Number(p.periodsPerWeek ?? 0),
        });
      }
    }
    return items;
  }

  async getQualificationRemovalImpact(
    institutionId: string,
    facultyId: string,
    removedSubjectIds: string[],
  ) {
    requireTenant(institutionId, 'getQualificationRemovalImpact');
    if (removedSubjectIds.length === 0) {
      return { affectedDrafts: [], publishedCount: 0 };
    }
    const removedSet = new Set(removedSubjectIds);
    const projects = await this.db
      .collection('projects')
      .find({ institutionId, deletedAt: null })
      .toArray();

    const affectedDrafts: Array<{
      projectId: string;
      projectName: string;
      status: string;
      sectionNames: string[];
      periodsPerWeek: number;
    }> = [];
    let publishedCount = 0;

    for (const p of projects) {
      const bpId = p.blueprintId ? String(p.blueprintId) : null;
      if (!bpId) continue;
      const bpNode = await this.db
        .collection('bp_nodes')
        .findOne({ institutionId, blueprintId: bpId });
      const state = (bpNode?.state ?? {}) as {
        subjects?: Array<{
          subjectId?: string;
          assignedFacultyId?: string | null;
          periodsPerWeek?: number;
        }>;
        sections?: Array<{ name?: string }>;
      };

      const matching = (state.subjects ?? []).filter(
        (s) => s.assignedFacultyId === facultyId && s.subjectId && removedSet.has(s.subjectId),
      );
      if (matching.length === 0) continue;

      const status = String(p.status ?? 'DRAFT');
      if (status === 'PUBLISHED') {
        publishedCount++;
        continue;
      }
      if (status === 'ARCHIVED') continue;

      const periodsPerWeek = matching.reduce((sum, s) => sum + Number(s.periodsPerWeek ?? 0), 0);
      const sectionNames = (state.sections ?? []).map((sec) => String(sec.name ?? 'Section'));
      affectedDrafts.push({
        projectId: String(p._id),
        projectName: String(p.name ?? 'Project'),
        status,
        sectionNames,
        periodsPerWeek,
      });
    }

    return { affectedDrafts, publishedCount };
  }

  async markDraftsForQualificationReview(institutionId: string, projectIds: string[]): Promise<void> {
    requireTenant(institutionId, 'markDraftsForQualificationReview');
    if (projectIds.length === 0) return;
    await this.db.collection('projects').updateMany(
      {
        institutionId,
        _id: { $in: projectIds },
        status: { $ne: 'PUBLISHED' },
        deletedAt: null,
      } as never,
      {
        $set: {
          resourceNeedsReview: true,
          updatedAt: new Date(),
        },
        $inc: { v: 1 },
      } as never,
    );
  }
}
