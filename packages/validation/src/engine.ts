import type { BlueprintDocumentState } from '@slotly/ops';
import { BLUEPRINT_RULES } from './blueprint-rules.js';
import { evaluateCandidateRules } from './candidate-rules.js';
import type {
  BlueprintValidationReport,
  CandidateConstraintOptions,
  CandidateValidationReport,
  RuleIssue,
  TimetableGridCell,
  ValidationSnapshot,
} from './types.js';

export function evaluateBlueprint(
  snapshot: ValidationSnapshot,
  state: BlueprintDocumentState,
): BlueprintValidationReport {
  const issues: RuleIssue[] = [];
  for (const rule of BLUEPRINT_RULES) {
    issues.push(...rule.evaluate(snapshot, state));
  }

  const blockingCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const optionalCount = issues.filter((i) => i.severity === 'info').length;

  const missingCount = Array.isArray(state.missingRequiredSubjects)
    ? state.missingRequiredSubjects.length
    : 0;
  // Weighted share of valid required items
  const totalRequiredItems =
    1 + // scope
    state.sections.length +
    state.subjects.length +
    missingCount;

  const invalidRequiredItems = Math.min(totalRequiredItems, blockingCount);
  const rawScore =
    totalRequiredItems > 0
      ? ((totalRequiredItems - invalidRequiredItems) / totalRequiredItems) * 100
      : 0;

  // Slight deduction for warnings so 0 blocking + warnings sits around 92%
  const warningPenalty = Math.min(12, warningCount * 4);
  const readinessPercent = Math.max(0, Math.min(100, Math.round(rawScore - warningPenalty)));

  return {
    valid: blockingCount === 0,
    readinessPercent,
    blockingCount,
    warningCount,
    optionalCount,
    issues,
  };
}

export function evaluateCandidate(
  snapshot: ValidationSnapshot,
  state: BlueprintDocumentState,
  cells: readonly TimetableGridCell[],
  options: CandidateConstraintOptions = {},
): CandidateValidationReport {
  const { issues, metrics } = evaluateCandidateRules('candidate', snapshot, state, cells, options);
  const hardViolationCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  return {
    valid: hardViolationCount === 0,
    stage: 'candidate',
    hardViolationCount,
    warningCount,
    infoCount,
    issues,
    metrics,
  };
}

export function evaluateFinal(
  snapshot: ValidationSnapshot,
  state: BlueprintDocumentState,
  cells: readonly TimetableGridCell[],
  options: CandidateConstraintOptions = {},
): CandidateValidationReport {
  const { issues, metrics } = evaluateCandidateRules('final', snapshot, state, cells, options);
  const hardViolationCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  return {
    valid: hardViolationCount === 0,
    stage: 'final',
    hardViolationCount,
    warningCount,
    infoCount,
    issues,
    metrics,
  };
}
