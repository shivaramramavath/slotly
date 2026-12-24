import type { ProjectListQuery } from '@slotly/contracts';
import type { ProjectEntity, ProjectSnapshotEntity, TemplateEntity } from '../../domain/entities.js';

export const PROJECTS_TOKENS = {
  PROJECTS_REPO: Symbol('PROJECTS_REPO'),
  TEMPLATES_REPO: Symbol('TEMPLATES_REPO'),
  BLUEPRINT_INITIALIZER: Symbol('BLUEPRINT_INITIALIZER'),
} as const;

export interface IProjectsRepository {
  findById(institutionId: string, projectId: string): Promise<ProjectEntity | null>;
  findMany(institutionId: string, query?: ProjectListQuery): Promise<ProjectEntity[]>;
  insertProject(
    institutionId: string,
    doc: Omit<ProjectEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<ProjectEntity>;
  updateProject(
    institutionId: string,
    projectId: string,
    patch: Partial<ProjectEntity>,
  ): Promise<ProjectEntity | null>;
  insertSnapshot(
    institutionId: string,
    doc: Omit<
      ProjectSnapshotEntity,
      '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<ProjectSnapshotEntity>;
  findLatestSnapshot(
    institutionId: string,
    projectId: string,
  ): Promise<ProjectSnapshotEntity | null>;
}

export interface ITemplatesRepository {
  findById(institutionId: string, id: string): Promise<TemplateEntity | null>;
  findVisible(institutionId: string): Promise<TemplateEntity[]>;
  insert(
    institutionId: string,
    doc: Omit<TemplateEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<TemplateEntity>;
  update(
    institutionId: string,
    id: string,
    patch: Partial<TemplateEntity>,
  ): Promise<TemplateEntity | null>;
  softDelete(institutionId: string, id: string): Promise<boolean>;
}
