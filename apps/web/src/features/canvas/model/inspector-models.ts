import { getEffectiveNodeRooms, type BlueprintDocumentState } from '@slotly/ops';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import { computeResourceCoverageWarnings, type ResourceSubTab } from './resource-picker';
import { pluralize } from './formatters';

export type InspectorTabKey = 'General' | 'Resources' | 'Constraints' | 'Checks';

/* ------------------------------------------------------------------ */
/* Constraints (SOLID: shared interface + base class)                  */
/* ------------------------------------------------------------------ */

export interface ConstraintValues {
  maxTeachingPeriodsPerDay: number;
  maxConsecutivePeriods: number;
  minBreakBetweenSessions: number;
  maxPeriodsPerSectionPerDay: number;
}

export interface IConstraintDefinition {
  readonly key: keyof ConstraintValues;
  readonly label: string;
  readonly description: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly defaultValue: number;
  getValue(state: BlueprintDocumentState, nodeId: string): number;
  isOverridden(state: BlueprintDocumentState, nodeId: string): boolean;
}

export abstract class BaseConstraintDefinition implements IConstraintDefinition {
  abstract readonly key: keyof ConstraintValues;
  abstract readonly label: string;
  abstract readonly description: string;
  abstract readonly unit: string;
  abstract readonly min: number;
  abstract readonly max: number;
  readonly step = 1;
  abstract readonly defaultValue: number;

  protected getNodeOverrideMap(
    state: BlueprintDocumentState,
    nodeId: string,
  ): Record<string, unknown> {
    if (!nodeId || nodeId === 'inst') return {};
    const raw = state.overrides[`nodeConstraints:${nodeId}`];
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  }

  isOverridden(state: BlueprintDocumentState, nodeId: string): boolean {
    if (nodeId && nodeId !== 'inst') {
      const nodeMap = this.getNodeOverrideMap(state, nodeId);
      return typeof nodeMap[this.key] === 'number';
    }
    const val = state.advanced[this.key];
    return typeof val === 'number' && val !== this.defaultValue;
  }

  getValue(state: BlueprintDocumentState, nodeId: string): number {
    const nodeMap = this.getNodeOverrideMap(state, nodeId);
    const nodeVal = nodeMap[this.key];
    if (typeof nodeVal === 'number' && Number.isFinite(nodeVal)) {
      return Math.min(this.max, Math.max(this.min, nodeVal));
    }
    const baseVal = state.advanced[this.key];
    if (typeof baseVal === 'number' && Number.isFinite(baseVal)) {
      return Math.min(this.max, Math.max(this.min, baseVal));
    }
    return this.defaultValue;
  }
}

export class MaxTeachingPeriodsPerDayConstraint extends BaseConstraintDefinition {
  readonly key = 'maxTeachingPeriodsPerDay' as const;
  readonly label = 'Teaching periods per faculty per day';
  readonly description = 'Maximum classes a faculty member can teach in one day.';
  readonly unit = 'periods/day';
  readonly min = 1;
  readonly max = 10;
  readonly defaultValue = 5;
}

export class MaxConsecutivePeriodsConstraint extends BaseConstraintDefinition {
  readonly key = 'maxConsecutivePeriods' as const;
  readonly label = 'Back-to-back periods allowed';
  readonly description = 'Maximum consecutive teaching periods before a break is required.';
  readonly unit = 'periods';
  readonly min = 1;
  readonly max = 8;
  readonly defaultValue = 3;
}

export class MinBreakBetweenSessionsConstraint extends BaseConstraintDefinition {
  readonly key = 'minBreakBetweenSessions' as const;
  readonly label = 'Minimum break between sessions';
  readonly description = 'Minimum free periods required between separate teaching blocks.';
  readonly unit = 'periods';
  readonly min = 0;
  readonly max = 4;
  readonly defaultValue = 1;
}

export class MaxPeriodsPerSectionPerDayConstraint extends BaseConstraintDefinition {
  readonly key = 'maxPeriodsPerSectionPerDay' as const;
  readonly label = 'Periods per section per day';
  readonly description = 'Maximum scheduled periods for a section in a single day.';
  readonly unit = 'periods/day';
  readonly min = 1;
  readonly max = 12;
  readonly defaultValue = 6;
}

export const CONSTRAINT_DEFINITIONS: readonly IConstraintDefinition[] = [
  new MaxTeachingPeriodsPerDayConstraint(),
  new MaxConsecutivePeriodsConstraint(),
  new MinBreakBetweenSessionsConstraint(),
  new MaxPeriodsPerSectionPerDayConstraint(),
];

export function evaluateConstraintConflicts(
  state: BlueprintDocumentState,
  nodeId: string,
): string[] {
  const vals: Record<string, number> = {};
  for (const def of CONSTRAINT_DEFINITIONS) {
    vals[def.key] = def.getValue(state, nodeId);
  }
  const conflicts: string[] = [];

  if (vals.maxConsecutivePeriods! > vals.maxTeachingPeriodsPerDay!) {
    conflicts.push(
      `Back-to-back periods (${vals.maxConsecutivePeriods}) exceeds daily faculty teaching limit (${vals.maxTeachingPeriodsPerDay}).`,
    );
  }
  if (vals.maxPeriodsPerSectionPerDay! < vals.maxConsecutivePeriods!) {
    conflicts.push(
      `Periods per section per day (${vals.maxPeriodsPerSectionPerDay}) is lower than back-to-back limit (${vals.maxConsecutivePeriods}).`,
    );
  }
  const weeklyPeriods = state.subjects.reduce((acc, s) => acc + s.periodsPerWeek, 0);
  const maxWeeklyCapacity = vals.maxPeriodsPerSectionPerDay! * 5;
  if (weeklyPeriods > maxWeeklyCapacity) {
    conflicts.push(
      `Weekly subject load (${weeklyPeriods}p) exceeds 5-day section cap (${maxWeeklyCapacity}p at ${vals.maxPeriodsPerSectionPerDay}p/day).`,
    );
  }

  return conflicts;
}

/* ------------------------------------------------------------------ */
/* Checks (SOLID: shared interface + base class)                       */
/* ------------------------------------------------------------------ */

export interface CheckFixTarget {
  tab: InspectorTabKey;
  subTab?: ResourceSubTab;
  fieldId?: string;
}

export interface BlueprintCheckItem {
  id: string;
  severity: 'blocking' | 'warning';
  title: string;
  detail: string;
  targetLabel: string;
  fixTarget: CheckFixTarget;
}

export interface CheckEvalContext {
  state: BlueprintDocumentState;
  nodeId: string;
  nodeLevel?: string;
  nodeStrength?: number;
  selectedFacultyIds: readonly string[];
  selectedRoomIds: readonly string[];
  facultyList: readonly ResourceRowDto[];
  roomList: readonly ResourceRowDto[];
}

export interface ICheckEvaluator {
  readonly id: string;
  evaluate(ctx: CheckEvalContext): BlueprintCheckItem[];
}

export abstract class BaseCheckEvaluator implements ICheckEvaluator {
  abstract readonly id: string;
  abstract evaluate(ctx: CheckEvalContext): BlueprintCheckItem[];
}

export class MissingSectionsCheck extends BaseCheckEvaluator {
  readonly id = 'CHK_SECTIONS';
  evaluate(ctx: CheckEvalContext): BlueprintCheckItem[] {
    if (ctx.state.sections.length > 0) return [];
    return [
      {
        id: this.id,
        severity: 'blocking',
        title: 'No sections configured',
        detail: 'Add at least one section on the canvas before generating a timetable.',
        targetLabel: 'Blueprint sections',
        fixTarget: { tab: 'General' },
      },
    ];
  }
}

export class MissingSubjectsCheck extends BaseCheckEvaluator {
  readonly id = 'CHK_SUBJECTS';
  evaluate(ctx: CheckEvalContext): BlueprintCheckItem[] {
    if (ctx.state.subjects.length > 0) return [];
    return [
      {
        id: this.id,
        severity: 'blocking',
        title: 'No subjects selected',
        detail: 'Select at least one subject in the Resources tab.',
        targetLabel: 'Subjects',
        fixTarget: { tab: 'Resources', subTab: 'subjects' },
      },
    ];
  }
}

export class UnassignedFacultyCheck extends BaseCheckEvaluator {
  readonly id = 'CHK_FACULTY';
  evaluate(ctx: CheckEvalContext): BlueprintCheckItem[] {
    return ctx.state.subjects
      .filter((s) => !s.assignedFacultyId)
      .map((s) => ({
        id: `${this.id}_${s.subjectId}`,
        severity: 'blocking' as const,
        title: `No faculty assigned to ${s.code}`,
        detail: `${s.name} (${pluralize(s.periodsPerWeek, 'period')}/wk) needs a qualified faculty member.`,
        targetLabel: `${s.code} · ${s.name}`,
        fixTarget: { tab: 'Resources', subTab: 'faculty' },
      }));
  }
}

export class MissingRequiredSubjectsCheck extends BaseCheckEvaluator {
  readonly id = 'CHK_MISSING_REQUIRED';
  evaluate(ctx: CheckEvalContext): BlueprintCheckItem[] {
    const missing = Array.isArray(ctx.state.missingRequiredSubjects)
      ? ctx.state.missingRequiredSubjects
      : [];
    return missing.map((name) => ({
      id: `${this.id}_${name}`,
      severity: 'blocking' as const,
      title: `Missing required subject: ${name}`,
      detail: 'Add this required curriculum subject from the library.',
      targetLabel: name,
      fixTarget: { tab: 'Resources', subTab: 'subjects' },
    }));
  }
}

export class NodeRoomPoolCheck extends BaseCheckEvaluator {
  readonly id = 'CHK_NODE_ROOMS';
  evaluate(ctx: CheckEvalContext): BlueprintCheckItem[] {
    if (ctx.nodeLevel !== 'semester' && ctx.nodeLevel !== 'batch') return [];
    const items: BlueprintCheckItem[] = [];
    const pool = getEffectiveNodeRooms(ctx.state, ctx.nodeId);
    const roomMap = new Map(ctx.roomList.map((r) => [r._id, r]));
    const effectiveRooms = pool.effectiveRoomIds
      .map((id) => roomMap.get(id))
      .filter((r): r is ResourceRowDto => Boolean(r && !r.archivedAt && r.type !== 'faculty_room'));

    if (effectiveRooms.length === 0) {
      items.push({
        id: `${this.id}_MISSING`,
        severity: 'warning',
        title: 'Missing room allocation',
        detail: `Assign rooms to this ${ctx.nodeLevel} pool for scheduling.`,
        targetLabel: ctx.nodeLevel === 'semester' ? 'Semester room pool' : 'Batch room pool',
        fixTarget: { tab: 'Resources', subTab: 'rooms' },
      });
      return items;
    }

    const maxSectionStrength = ctx.state.sections.reduce((m, s) => Math.max(m, s.strength), 0);
    const requiredCapacity = ctx.nodeStrength ?? maxSectionStrength;
    if (requiredCapacity > 0) {
      const maxCap = effectiveRooms.reduce((m, r) => Math.max(m, r.capacity ?? 0), 0);
      if (maxCap > 0 && maxCap < requiredCapacity) {
        items.push({
          id: `${this.id}_CAPACITY`,
          severity: 'blocking',
          title: 'Insufficient room capacity',
          detail: `Student count (${requiredCapacity}) exceeds largest assigned room (${maxCap}).`,
          targetLabel: 'Room capacity',
          fixTarget: { tab: 'Resources', subTab: 'rooms' },
        });
      }
    }

    const availableTypes = new Set(effectiveRooms.map((r) => (r.type ?? 'classroom').toLowerCase()));
    for (const sub of ctx.state.subjects) {
      const reqType = (sub.requiredRoomType ?? 'classroom').toLowerCase();
      if (reqType !== 'classroom' && !availableTypes.has(reqType)) {
        items.push({
          id: `${this.id}_TYPE_${sub.subjectId}`,
          severity: 'warning',
          title: `No ${reqType.replace(/_/g, ' ')} in room pool`,
          detail: `${sub.code} (${sub.name}) requires a ${reqType.replace(/_/g, ' ')}.`,
          targetLabel: `${sub.code} · ${sub.name}`,
          fixTarget: { tab: 'Resources', subTab: 'rooms' },
        });
      }
    }

    return items;
  }
}

export class ResourceCoverageCheck extends BaseCheckEvaluator {
  readonly id = 'CHK_COVERAGE';
  evaluate(ctx: CheckEvalContext): BlueprintCheckItem[] {
    const warnings = computeResourceCoverageWarnings(
      ctx.state,
      ctx.selectedFacultyIds,
      ctx.selectedRoomIds,
      ctx.facultyList,
      ctx.roomList,
    );
    return warnings.map((msg, idx) => ({
      id: `${this.id}_${idx}`,
      severity: 'warning' as const,
      title: 'Resource capacity warning',
      detail: msg,
      targetLabel: msg.includes('faculty') ? 'Faculty pool' : 'Room pool',
      fixTarget: {
        tab: 'Resources',
        subTab: msg.includes('faculty') ? 'faculty' : 'rooms',
      },
    }));
  }
}

export class ConstraintConflictCheck extends BaseCheckEvaluator {
  readonly id = 'CHK_CONSTRAINTS';
  evaluate(ctx: CheckEvalContext): BlueprintCheckItem[] {
    return evaluateConstraintConflicts(ctx.state, ctx.nodeId).map((msg, idx) => ({
      id: `${this.id}_${idx}`,
      severity: 'warning' as const,
      title: 'Constraint conflict',
      detail: msg,
      targetLabel: 'Scheduling constraints',
      fixTarget: { tab: 'Constraints' },
    }));
  }
}

export const CHECK_EVALUATORS: readonly ICheckEvaluator[] = [
  new MissingSectionsCheck(),
  new MissingSubjectsCheck(),
  new MissingRequiredSubjectsCheck(),
  new UnassignedFacultyCheck(),
  new NodeRoomPoolCheck(),
  new ResourceCoverageCheck(),
  new ConstraintConflictCheck(),
];

export function runBlueprintChecks(ctx: CheckEvalContext): BlueprintCheckItem[] {
  return CHECK_EVALUATORS.flatMap((ev) => ev.evaluate(ctx));
}

/* ------------------------------------------------------------------ */
/* General Tab Summary & Setup Checklist                               */
/* ------------------------------------------------------------------ */

export interface SetupProgressStep {
  id: string;
  label: string;
  done: boolean;
  targetTab: InspectorTabKey;
}

export function computeSetupChecklist(state: BlueprintDocumentState): SetupProgressStep[] {
  const hasScope = Boolean(
    state.scope.academicYear?.trim() && state.scope.term?.trim() && state.scope.semester?.trim(),
  );
  const hasSections = state.sections.length > 0;
  const hasSubjects = state.subjects.length > 0;
  const allFacultyAssigned =
    hasSubjects && state.subjects.every((s) => Boolean(s.assignedFacultyId));

  return [
    { id: 'scope', label: 'Academic year, term & semester set', done: hasScope, targetTab: 'General' },
    { id: 'sections', label: 'At least 1 section added', done: hasSections, targetTab: 'General' },
    { id: 'subjects', label: 'Subjects selected', done: hasSubjects, targetTab: 'Resources' },
    {
      id: 'faculty',
      label: 'Faculty assigned to subjects',
      done: allFacultyAssigned,
      targetTab: 'Resources',
    },
  ];
}
