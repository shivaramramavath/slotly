import type { RuleIssue, ValidationStage } from '@slotly/validation';
import type { BaseEntity } from '../../../shared/application/interfaces/repository.port.js';

export interface ResolvedIssueEntry {
  ruleId: string;
  message: string;
  resolvedAt: Date;
}

export interface ValidationRunEntity extends BaseEntity {
  projectId: string;
  stage: ValidationStage;
  blueprintRev: number;
  constraintVersion: number;
  snapshotVersion: number;
  checksCount: number;
  passedCount: number;
  blockingCount: number;
  warningCount: number;
  infoCount: number;
  readinessPercent: number;
  valid: boolean;
  issues: RuleIssue[];
  resolvedIssues: ResolvedIssueEntry[];
  note: string;
  runRef?: string;
  triggeredBy: string;
}
