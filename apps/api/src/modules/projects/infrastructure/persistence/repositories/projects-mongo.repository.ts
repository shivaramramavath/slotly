import type { ProjectListQuery } from '@slotly/contracts';
import type { Collection, Db } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import { TenantRequiredError } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import type { ProjectEntity, ProjectSnapshotEntity, TemplateEntity } from '../../../domain/entities.js';
import type { IProjectsRepository, ITemplatesRepository } from '../../../application/interfaces/projects.ports.js';

function requireTenant(institutionId: string, op: string): void {
  if (!institutionId || institutionId.trim() === '') {
    throw new TenantRequiredError(op);
  }
}

export class MongoProjectsRepository implements IProjectsRepository {
  private readonly projectsCol: Collection<ProjectEntity>;
  private readonly snapshotsCol: Collection<ProjectSnapshotEntity>;

  constructor(
    db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {
    this.projectsCol = db.collection<ProjectEntity>('projects');
    this.snapshotsCol = db.collection<ProjectSnapshotEntity>('project_snapshots');
  }

  async findById(institutionId: string, projectId: string): Promise<ProjectEntity | null> {
    requireTenant(institutionId, 'findProjectById');
    return this.projectsCol.findOne({ institutionId, _id: projectId, deletedAt: null });
  }

  async findMany(
    institutionId: string,
    query: ProjectListQuery = {},
  ): Promise<ProjectEntity[]> {
    requireTenant(institutionId, 'findProjects');
    const filter: Record<string, unknown> = { institutionId, deletedAt: null };
    if (query.status) filter.status = query.status;
    const list = await this.projectsCol.find(filter).sort({ createdAt: -1 }).toArray();
    if (!query.search) return list;
    const s = query.search.toLowerCase();
    return list.filter(
      (p) => p.name.toLowerCase().includes(s) || p.term.toLowerCase().includes(s),
    );
  }

  async insertProject(
    institutionId: string,
    doc: Omit<ProjectEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<ProjectEntity> {
    requireTenant(institutionId, 'insertProject');
    const now = this.clock.now();
    const entity: ProjectEntity = {
      ...doc,
      _id: this.idGen.nextId(),
      institutionId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.projectsCol.insertOne(entity);
    return entity;
  }

  async updateProject(
    institutionId: string,
    projectId: string,
    patch: Partial<ProjectEntity>,
  ): Promise<ProjectEntity | null> {
    requireTenant(institutionId, 'updateProject');
    return this.projectsCol.findOneAndUpdate(
      { institutionId, _id: projectId, deletedAt: null },
      { $set: { ...patch, updatedAt: this.clock.now() }, $inc: { v: 1 } },
      { returnDocument: 'after' },
    );
  }

  async insertSnapshot(
    institutionId: string,
    doc: Omit<
      ProjectSnapshotEntity,
      '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<ProjectSnapshotEntity> {
    requireTenant(institutionId, 'insertSnapshot');
    const now = this.clock.now();
    const entity: ProjectSnapshotEntity = {
      ...doc,
      _id: this.idGen.nextId(),
      institutionId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.snapshotsCol.insertOne(entity);
    return entity;
  }

  async findLatestSnapshot(
    institutionId: string,
    projectId: string,
  ): Promise<ProjectSnapshotEntity | null> {
    requireTenant(institutionId, 'findLatestSnapshot');
    return this.snapshotsCol
      .find({ institutionId, projectId, deletedAt: null })
      .sort({ snapshotVersion: -1 })
      .limit(1)
      .next();
  }
}

export class MongoTemplatesRepository implements ITemplatesRepository {
  private readonly col: Collection<TemplateEntity>;

  constructor(
    db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {
    this.col = db.collection<TemplateEntity>('templates');
  }

  async findById(institutionId: string, id: string): Promise<TemplateEntity | null> {
    requireTenant(institutionId, 'findTemplateById');
    return this.col.findOne({
      _id: id,
      deletedAt: null,
      $or: [{ institutionId }, { visibility: 'public' }],
    });
  }

  async findVisible(institutionId: string): Promise<TemplateEntity[]> {
    requireTenant(institutionId, 'findVisibleTemplates');
    return this.col
      .find({
        deletedAt: null,
        $or: [{ institutionId }, { visibility: 'public' }],
      })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async insert(
    institutionId: string,
    doc: Omit<TemplateEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<TemplateEntity> {
    requireTenant(institutionId, 'insertTemplate');
    const now = this.clock.now();
    const entity: TemplateEntity = {
      ...doc,
      _id: this.idGen.nextId(),
      institutionId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.col.insertOne(entity);
    return entity;
  }

  async update(
    institutionId: string,
    id: string,
    patch: Partial<TemplateEntity>,
  ): Promise<TemplateEntity | null> {
    requireTenant(institutionId, 'updateTemplate');
    return this.col.findOneAndUpdate(
      { institutionId, _id: id, deletedAt: null },
      { $set: { ...patch, updatedAt: this.clock.now() }, $inc: { v: 1 } },
      { returnDocument: 'after' },
    );
  }

  async softDelete(institutionId: string, id: string): Promise<boolean> {
    requireTenant(institutionId, 'softDeleteTemplate');
    const res = await this.col.updateOne(
      { institutionId, _id: id, deletedAt: null },
      { $set: { deletedAt: this.clock.now() }, $inc: { v: 1 } },
    );
    return res.modifiedCount === 1;
  }
}
