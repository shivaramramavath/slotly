export interface BaseEntity {
  _id: string;
  institutionId: string;
  v: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlatformEntity {
  _id: string;
  v: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITenantRepository<T extends BaseEntity> {
  findById(institutionId: string, id: string, includeDeleted?: boolean): Promise<T | null>;
  findMany(institutionId: string, filter?: Partial<T>, includeDeleted?: boolean): Promise<T[]>;
  insert(
    institutionId: string,
    doc: Omit<T, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<T>;
  updateWithVersion(
    institutionId: string,
    id: string,
    expectedV: number,
    patch: Partial<Omit<T, '_id' | 'institutionId' | 'v'>>,
  ): Promise<T | null>;
  softDelete(institutionId: string, id: string, expectedV: number): Promise<boolean>;
}
