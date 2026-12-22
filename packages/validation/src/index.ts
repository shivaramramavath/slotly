import { z } from 'zod';

export * from './types.js';
export * from './blueprint-rules.js';
export * from './candidate-rules.js';
export * from './engine.js';
export * from './node-status.js';

export const SeveritySchema = z.enum(['BLOCKING', 'WARNING', 'INFO']);
export type Severity = z.infer<typeof SeveritySchema>;

export const ValidationIssueSchema = z.object({
  ruleId: z.string(),
  severity: SeveritySchema,
  message: z.string(),
  entityId: z.string().optional(),
  entityType: z.string().optional(),
});
export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;

export interface ValidationResult {
  valid: boolean;
  blockingCount: number;
  warningCount: number;
  issues: ValidationIssue[];
}

export function summarizeValidation(issues: readonly ValidationIssue[]): ValidationResult {
  const blockingCount = issues.filter((i) => i.severity === 'BLOCKING').length;
  const warningCount = issues.filter((i) => i.severity === 'WARNING').length;
  return {
    valid: blockingCount === 0,
    blockingCount,
    warningCount,
    issues: [...issues],
  };
}
