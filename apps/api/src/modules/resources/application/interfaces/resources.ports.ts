import type { ResourceKind } from '@slotly/contracts';
import type {
  AnyResource,
  FacultyResource,
  ImportJobEntity,
  ImportRowEntity,
  ResourceUsageItem,
  RoomResource,
  SubjectResource,
} from '../../domain/entities.js';

export const RESOURCES_TOKENS = {
  RESOURCE_REPO: Symbol('RESOURCE_REPO'),
  IMPORT_REPO: Symbol('IMPORT_REPO'),
  USAGE_PROVIDER: Symbol('USAGE_PROVIDER'),
  RESOURCE_CACHE: Symbol('RESOURCE_CACHE'),
} as const;

export interface ResourceListFilter {
  search?: string;
  department?: string;
  programScope?: string;
  semester?: string;
  status?: string;
  type?: string;
  building?: string;
  ownerDepartment?: string;
  includeArchived?: boolean;
  sortBy?: 'name' | 'department' | 'createdAt' | 'capacity' | 'periodsPerWeek';
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface PaginatedResourcesResult<T extends AnyResource> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ResourceChangeNoticeDto {
  projectId: string;
  projectName: string;
  projectStatus: string;
  reason: string;
  updatedAt: string;
}

export interface IResourceRepository {
  findById<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    id: string,
  ): Promise<T | null>;
  findMany<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    filter?: ResourceListFilter,
  ): Promise<T[]>;
  findManyPaginated<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    filter?: ResourceListFilter,
  ): Promise<PaginatedResourcesResult<T>>;
  listProjectChangeNotices(institutionId: string): Promise<ResourceChangeNoticeDto[]>;
  decideProjectChangeNotice(
    institutionId: string,
    projectId: string,
    decision: 'keep' | 'update',
  ): Promise<boolean>;
  countByKind(institutionId: string): Promise<{ faculty: number; subjects: number; rooms: number }>;
  findFacultyByFacultyId(institutionId: string, facultyId: string): Promise<FacultyResource | null>;
  findFacultyByEmail(institutionId: string, email: string): Promise<FacultyResource | null>;
  findSubjectByCodeScope(
    institutionId: string,
    code: string,
    programScope: string,
    semester: string,
  ): Promise<SubjectResource | null>;
  findRoomByBuildingNumber(
    institutionId: string,
    building: string,
    number: string,
  ): Promise<RoomResource | null>;
  findRoomByFixedSection(institutionId: string, sectionId: string): Promise<RoomResource | null>;
  insert<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    doc: Omit<T, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<T>;
  updateWithVersion<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    id: string,
    expectedV: number,
    patch: Partial<Omit<T, '_id' | 'institutionId' | 'v'>>,
  ): Promise<T | null>;
  hardDelete(institutionId: string, kind: ResourceKind, id: string): Promise<boolean>;
}

export interface IImportRepository {
  createJob(
    institutionId: string,
    job: Omit<ImportJobEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<ImportJobEntity>;
  findJob(institutionId: string, importId: string): Promise<ImportJobEntity | null>;
  updateJob(
    institutionId: string,
    importId: string,
    patch: Partial<ImportJobEntity>,
  ): Promise<void>;
  insertRows(
    institutionId: string,
    rows: Array<
      Omit<ImportRowEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>
    >,
  ): Promise<void>;
  findRows(institutionId: string, importId: string): Promise<ImportRowEntity[]>;
}

export interface IResourceUsageProvider {
  getUsage(
    institutionId: string,
    kind: ResourceKind,
    resourceId: string,
  ): Promise<ResourceUsageItem[]>;
  getQualificationRemovalImpact(
    institutionId: string,
    facultyId: string,
    removedSubjectIds: string[],
  ): Promise<{
    affectedDrafts: Array<{
      projectId: string;
      projectName: string;
      status: string;
      sectionNames: string[];
      periodsPerWeek: number;
    }>;
    publishedCount: number;
  }>;
  markDraftsForQualificationReview(institutionId: string, projectIds: string[]): Promise<void>;
}

export class NoopResourceUsageProvider implements IResourceUsageProvider {
  async getUsage(): Promise<ResourceUsageItem[]> {
    return [];
  }
  async getQualificationRemovalImpact() {
    return { affectedDrafts: [], publishedCount: 0 };
  }
  async markDraftsForQualificationReview() {}
}

export interface IResourceCache {
  getById<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    id: string,
    loader: () => Promise<T | null>,
  ): Promise<T | null>;
  syncAfterWrite<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    entity: T,
    expectedPrevV: number,
  ): Promise<void>;
  tombstone(institutionId: string, kind: ResourceKind, id: string): Promise<void>;
}
