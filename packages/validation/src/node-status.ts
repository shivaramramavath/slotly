import { evaluateBlueprint } from './engine.js';
import type { BlueprintDocumentState } from '@slotly/ops';
import type { RuleIssue, ValidationSnapshot } from './types.js';

export type NodeStatusTone = 'complete' | 'attention' | 'blocked';

export interface NodeHealthSummary {
  nodeId: string;
  status: NodeStatusTone;
  progress: number | null;
  blockingCount: number;
  warningCount: number;
  issues: RuleIssue[];
}

export function evaluateNodeHealth(
  snapshot: ValidationSnapshot | null,
  state: BlueprintDocumentState,
  nodeId: string,
  isRoot = false,
): NodeHealthSummary {
  if (!snapshot) {
    return {
      nodeId,
      status: 'attention',
      progress: null,
      blockingCount: 0,
      warningCount: 0,
      issues: [],
    };
  }

  const report = evaluateBlueprint(snapshot, state);
  const matching = isRoot
    ? report.issues
    : report.issues.filter(
        (iss) => iss.entityRefs.includes(nodeId) || iss.entityRefs.length === 0,
      );

  const blockingCount = matching.filter((i) => i.severity === 'error').length;
  const warningCount = matching.filter((i) => i.severity === 'warning').length;

  let status: NodeStatusTone = 'complete';
  if (blockingCount > 0) status = 'blocked';
  else if (warningCount > 0) status = 'attention';

  const totalChecks = Math.max(1, state.subjects.length + state.sections.length);
  const failedChecks = Math.min(totalChecks, blockingCount + warningCount);
  const progress = Math.round(((totalChecks - failedChecks) / totalChecks) * 100);

  return {
    nodeId,
    status,
    progress,
    blockingCount,
    warningCount,
    issues: matching,
  };
}
