import type { BlueprintDocumentState } from '@slotly/ops';
import type { RuleIssue, ValidationSnapshot } from './types.js';

export interface BlueprintRule {
  id: string;
  severity: 'error' | 'warning' | 'info';
  stage: 'blueprint';
  evaluate(snapshot: ValidationSnapshot, state: BlueprintDocumentState): RuleIssue[];
}

export const BLUEPRINT_RULES: BlueprintRule[] = [
  {
    id: 'BP_SCOPE_COMPLETE',
    severity: 'error',
    stage: 'blueprint',
    evaluate(_snapshot, state) {
      if (state.sections.length === 0) {
        return [
          {
            ruleId: 'BP_SCOPE_COMPLETE',
            severity: 'error',
            stage: 'blueprint',
            group: 'Academic setup',
            message: 'Select or add at least one section to schedule.',
            entityRefs: ['scope'],
            suggestedFixes: [{ label: 'Add section', step: 1 }],
          },
        ];
      }
      return [];
    },
  },
  {
    id: 'BP_STRENGTH_SET',
    severity: 'error',
    stage: 'blueprint',
    evaluate(_snapshot, state) {
      const issues: RuleIssue[] = [];
      for (const sec of state.sections) {
        if (!sec.strength || sec.strength <= 0) {
          issues.push({
            ruleId: 'BP_STRENGTH_SET',
            severity: 'error',
            stage: 'blueprint',
            group: 'Academic setup',
            message: `Section ${sec.name} must have a positive student strength.`,
            entityRefs: [sec.sectionId],
            suggestedFixes: [{ label: 'Set strength', step: 1 }],
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_ROOM_CAPACITY_VS_STRENGTH',
    severity: 'warning',
    stage: 'blueprint',
    evaluate(snapshot, state) {
      const issues: RuleIssue[] = [];
      const roomMap = new Map(snapshot.rooms.map((r) => [r.id, r]));
      for (const sec of state.sections) {
        if (!sec.fixedRoomId) continue;
        const room = roomMap.get(sec.fixedRoomId);
        if (room && sec.strength > room.capacity) {
          issues.push({
            ruleId: 'BP_ROOM_CAPACITY_VS_STRENGTH',
            severity: 'warning',
            stage: 'blueprint',
            group: 'Resources',
            message: `${sec.name} strength (${sec.strength}) is higher than ${room.name} capacity (${room.capacity}).`,
            entityRefs: [sec.sectionId, room.id],
            suggestedFixes: [{ label: 'Review room', step: 3 }],
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_MISSING_REQUIRED_SUBJECT',
    severity: 'error',
    stage: 'blueprint',
    evaluate(_snapshot, state) {
      const missing = Array.isArray(state.missingRequiredSubjects)
        ? state.missingRequiredSubjects
        : [];
      return missing.map((name) => ({
        ruleId: 'BP_MISSING_REQUIRED_SUBJECT',
        severity: 'error' as const,
        stage: 'blueprint' as const,
        group: 'Subjects & curriculum',
        message: `${name} is missing from the curriculum.`,
        entityRefs: [name],
        suggestedFixes: [{ label: 'Select or add subject', step: 2 }],
      }));
    },
  },
  {
    id: 'BP_SUBJECT_FACULTY_ASSIGNED',
    severity: 'error',
    stage: 'blueprint',
    evaluate(_snapshot, state) {
      const issues: RuleIssue[] = [];
      for (const sub of state.subjects) {
        if (sub.isRequired && !sub.assignedFacultyId) {
          issues.push({
            ruleId: 'BP_SUBJECT_FACULTY_ASSIGNED',
            severity: 'error',
            stage: 'blueprint',
            group: 'Resources',
            message: `${sub.name} has no assigned faculty.`,
            entityRefs: [sub.subjectId],
            suggestedFixes: [{ label: 'Assign faculty', step: 3 }],
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_FACULTY_QUALIFIED',
    severity: 'error',
    stage: 'blueprint',
    evaluate(snapshot, state) {
      const issues: RuleIssue[] = [];
      const facMap = new Map(snapshot.faculty.map((f) => [f.id, f]));
      for (const sub of state.subjects) {
        if (!sub.assignedFacultyId) continue;
        const fac = facMap.get(sub.assignedFacultyId);
        if (fac && !fac.qualifiedSubjectIds.includes(sub.subjectId)) {
          issues.push({
            ruleId: 'BP_FACULTY_QUALIFIED',
            severity: 'error',
            stage: 'blueprint',
            group: 'Resources',
            message: `${fac.name} is not qualified for ${sub.name}.`,
            entityRefs: [sub.subjectId, fac.id],
            suggestedFixes: [{ label: 'Assign eligible faculty', step: 3 }],
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_FACULTY_NEAR_LIMIT',
    severity: 'warning',
    stage: 'blueprint',
    evaluate(snapshot, state) {
      const issues: RuleIssue[] = [];
      const facMap = new Map(snapshot.faculty.map((f) => [f.id, f]));
      const loadByFac = new Map<string, number>();
      for (const sub of state.subjects) {
        if (!sub.assignedFacultyId) continue;
        loadByFac.set(
          sub.assignedFacultyId,
          (loadByFac.get(sub.assignedFacultyId) ?? 0) + sub.periodsPerWeek,
        );
      }
      for (const [facId, periods] of loadByFac.entries()) {
        const fac = facMap.get(facId);
        if (fac && fac.maxPeriods > 0 && periods / fac.maxPeriods >= 0.85) {
          issues.push({
            ruleId: 'BP_FACULTY_NEAR_LIMIT',
            severity: 'warning',
            stage: 'blueprint',
            group: 'Resources',
            message: `${fac.name} is near weekly workload limit (${periods} / ${fac.maxPeriods} periods).`,
            entityRefs: [fac.id],
            suggestedFixes: [{ label: 'Review workload', step: 3 }],
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_ROOM_TYPE_EQUIPMENT_MATCH',
    severity: 'error',
    stage: 'blueprint',
    evaluate(snapshot, state) {
      const issues: RuleIssue[] = [];
      const roomMap = new Map(snapshot.rooms.map((r) => [r.id, r]));
      for (const sub of state.subjects) {
        if (!sub.assignedRoomId) continue;
        const room = roomMap.get(sub.assignedRoomId);
        if (!room) continue;
        if (room.type === 'faculty_room') {
          issues.push({
            ruleId: 'BP_ROOM_TYPE_EQUIPMENT_MATCH',
            severity: 'error',
            stage: 'blueprint',
            group: 'Resources',
            message: `${room.name} is a faculty room and cannot be used for ${sub.name}.`,
            entityRefs: [sub.subjectId, room.id],
            suggestedFixes: [{ label: 'Select teaching room', step: 3 }],
          });
        } else if (sub.requiredRoomType !== room.type) {
          issues.push({
            ruleId: 'BP_ROOM_TYPE_EQUIPMENT_MATCH',
            severity: 'error',
            stage: 'blueprint',
            group: 'Resources',
            message: `${sub.name} requires ${sub.requiredRoomType}, but ${room.name} is ${room.type}.`,
            entityRefs: [sub.subjectId, room.id],
            suggestedFixes: [{ label: 'Change room', step: 3 }],
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_ELECTIVE_GROUP_INFO',
    severity: 'info',
    stage: 'blueprint',
    evaluate(_snapshot, state) {
      const ungrouped = state.subjects.filter((s) => !s.isRequired && !s.electiveGroup);
      if (ungrouped.length > 0) {
        return [
          {
            ruleId: 'BP_ELECTIVE_GROUP_INFO',
            severity: 'info',
            stage: 'blueprint',
            group: 'Advanced settings',
            message: `${ungrouped.length} optional subject(s) have no elective group.`,
            entityRefs: ungrouped.map((u) => u.subjectId),
            suggestedFixes: [{ label: 'Group electives', step: 4 }],
          },
        ];
      }
      return [];
    },
  },
  {
    id: 'BP_ARCHIVED_RESOURCE_USED',
    severity: 'warning',
    stage: 'blueprint',
    evaluate(snapshot, state) {
      const issues: RuleIssue[] = [];
      const facMap = new Map(snapshot.faculty.map((f) => [f.id, f]));
      for (const sub of state.subjects) {
        if (sub.assignedFacultyId && facMap.get(sub.assignedFacultyId)?.archived) {
          issues.push({
            ruleId: 'BP_ARCHIVED_RESOURCE_USED',
            severity: 'warning',
            stage: 'blueprint',
            group: 'Resources',
            message: `Assigned faculty for ${sub.name} is archived.`,
            entityRefs: [sub.subjectId, sub.assignedFacultyId],
            suggestedFixes: [{ label: 'Reassign faculty', step: 3 }],
          });
        }
      }
      return issues;
    },
  },
];
