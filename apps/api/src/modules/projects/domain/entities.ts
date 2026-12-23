import type { ProjectStartFrom, ProjectStatus, TemplateVisibility } from '@slotly/contracts';
import type { BlueprintDocumentState } from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';
import type { BaseEntity } from '../../../shared/application/interfaces/repository.port.js';
import type { StructureLevel, StructureNode, TimetableDefaults } from '@slotly/contracts';

export interface ProjectEntity extends BaseEntity {
  name: string;
  term: string;
  academicYear: string;
  startDate?: string;
  endDate?: string;
  department?: string;
  program?: string;
  startFrom: ProjectStartFrom;
  status: ProjectStatus;
  defaultsVersion: number;
  activeSnapshotVersion: number;
  readinessPercent: number;
  blueprintId: string;
  createdBy: string;
}

export interface ProjectSnapshotEntity extends BaseEntity {
  projectId: string;
  snapshotVersion: number;
  hash: string;
  chunked: boolean;
  levels: StructureLevel[];
  nodes: StructureNode[];
  timetableDefaults: TimetableDefaults;
  overrides: {
    workingDays?: string[];
    periodsPerDay?: number;
  };
  resources: ValidationSnapshot;
}

export interface TemplateEntity extends BaseEntity {
  name: string;
  description: string;
  visibility: TemplateVisibility;
  reviewStatus: 'none' | 'pending_review' | 'approved';
  usageCount: number;
  includeConstraints: boolean;
  includeResourceAssignments: boolean;
  blueprintTemplate: BlueprintDocumentState;
  createdBy: string;
}
