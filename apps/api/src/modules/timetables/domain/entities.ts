import type { TimetableGridCell, TimetableOp } from '@slotly/ops';
import type { RuleIssue } from '@slotly/validation';
import type { BaseEntity } from '../../../shared/application/interfaces/repository.port.js';

export type TimetableVersionStatus = 'Draft' | 'Validated' | 'Published' | 'Archived';

export interface TimetableVersionEntity extends BaseEntity {
  projectId: string;
  versionNumber: number;
  label: string;
  name?: string;
  note?: string;
  status: TimetableVersionStatus;
  sourceRunId?: string;
  sourceOptionKey?: string;
  rev: number;
  cells: TimetableGridCell[];
  validationSummary?: {
    errors: number;
    warnings: number;
    info: number;
    issues: RuleIssue[];
  };
  publishedAt?: Date;
  publishedBy?: string;
  publishedByName?: string;
  publicShareEnabled?: boolean;
  publicShareToken?: string | null;
  publicShareScope?: string;
  createdBy: string;
}

export interface TimetableOpLogEntity extends BaseEntity {
  draftId: string;
  seq: number;
  opId: string;
  schemaVersion: number;
  op: TimetableOp;
  actorId: string;
}
