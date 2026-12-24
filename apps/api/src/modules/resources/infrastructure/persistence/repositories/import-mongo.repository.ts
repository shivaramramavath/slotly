import type { Collection, Db } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import { TenantRequiredError } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import type { ImportJobEntity, ImportRowEntity } from '../../../domain/entities.js';
import type { IImportRepository } from '../../../application/interfaces/resources.ports.js';

function requireTenant(institutionId: string, operation: string): void {
  if (!institutionId || institutionId.trim() === '') {
    throw new TenantRequiredError(operation);
  }
}

export class MongoImportRepository implements IImportRepository {
  private readonly jobsCol: Collection<ImportJobEntity>;
  private readonly rowsCol: Collection<ImportRowEntity>;

  constructor(
    db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {
    this.jobsCol = db.collection<ImportJobEntity>('import_jobs');
    this.rowsCol = db.collection<ImportRowEntity>('import_rows');
  }

  async createJob(
    institutionId: string,
    job: Omit<ImportJobEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<ImportJobEntity> {
    requireTenant(institutionId, 'createImportJob');
    const now = this.clock.now();
    const doc: ImportJobEntity = {
      ...job,
      _id: this.idGen.nextId(),
      institutionId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.jobsCol.insertOne(doc);
    return doc;
  }

  async findJob(institutionId: string, importId: string): Promise<ImportJobEntity | null> {
    requireTenant(institutionId, 'findImportJob');
    return this.jobsCol.findOne({ institutionId, _id: importId, deletedAt: null });
  }

  async updateJob(
    institutionId: string,
    importId: string,
    patch: Partial<ImportJobEntity>,
  ): Promise<void> {
    requireTenant(institutionId, 'updateImportJob');
    await this.jobsCol.updateOne(
      { institutionId, _id: importId },
      { $set: { ...patch, updatedAt: this.clock.now() }, $inc: { v: 1 } },
    );
  }

  async insertRows(
    institutionId: string,
    rows: Array<
      Omit<ImportRowEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>
    >,
  ): Promise<void> {
    requireTenant(institutionId, 'insertImportRows');
    if (rows.length === 0) return;
    const now = this.clock.now();
    const docs: ImportRowEntity[] = rows.map((r) => ({
      ...r,
      _id: this.idGen.nextId(),
      institutionId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    }));
    await this.rowsCol.insertMany(docs);
  }

  async findRows(institutionId: string, importId: string): Promise<ImportRowEntity[]> {
    requireTenant(institutionId, 'findImportRows');
    return this.rowsCol
      .find({ institutionId, importId, deletedAt: null })
      .sort({ rowNumber: 1 })
      .toArray();
  }
}
