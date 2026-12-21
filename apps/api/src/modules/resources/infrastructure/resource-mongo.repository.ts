import type { ResourceKind } from '@slotly/contracts';
import type { Collection, Db, Filter, OptionalUnlessRequiredId } from 'mongodb';
import type { IClock } from '../../../shared/domain/ports/clock.port.js';
import type { IIdGenerator } from '../../../shared/domain/ports/id-generator.port.js';
import { SystemClock } from '../../../shared/infrastructure/adapters/clock.adapter.js';
import { UlidGenerator } from '../../../shared/infrastructure/adapters/id-generator.adapter.js';
import { TenantRequiredError } from '../../../shared/infrastructure/persistence/base.repository.js';
import type {
  AnyResource,
  FacultyResource,
  RoomResource,
  SubjectResource,
} from '../domain/entities.js';
import type {
  IResourceRepository,
  ResourceListFilter,
} from '../domain/ports.js';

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

  async hardDelete(institutionId: string, kind: ResourceKind, id: string): Promise<boolean> {
    requireTenant(institutionId, 'hardDelete');
    const res = await this.col<AnyResource>(kind).deleteOne({
      institutionId,
      _id: id,
    });
    return res.deletedCount === 1;
  }
}
