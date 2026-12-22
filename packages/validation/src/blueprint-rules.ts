import { getEffectiveNodeRooms, type BlueprintDocumentState } from '@slotly/ops';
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
      const hierarchyNodes = state.hierarchyNodes ?? [];
      const hTargets = hierarchyNodes.filter(
        (n) => n.level === 'section' || n.level === 'batch',
      );
      const seen = new Set(hTargets.map((n) => n.id));
      const nodeTargets = [
        ...hTargets.map((n) => ({ id: n.id, label: n.label, level: n.level })),
        ...state.sections
          .filter((s) => !seen.has(s.sectionId))
          .map((s) => ({ id: s.sectionId, label: s.name, level: 'section' as const })),
      ];

      for (const target of nodeTargets) {
        const pool = getEffectiveNodeRooms(state, target.id);
        for (const roomId of pool.ownRoomIds) {
          const room = roomMap.get(roomId);
          if (!room) continue;
          if (room.type === 'faculty_room') {
            issues.push({
              ruleId: 'BP_ROOM_TYPE_EQUIPMENT_MATCH',
              severity: 'error',
              stage: 'blueprint',
              group: 'Resources',
              message: `${room.name} is a faculty room and cannot be assigned to ${target.label}.`,
              entityRefs: [target.id, room.id],
              suggestedFixes: [{ label: 'Remove faculty room', step: 3 }],
            });
          }
        }

        if (pool.effectiveRoomIds.length > 0 && state.subjects.length > 0) {
          const poolRooms = pool.effectiveRoomIds
            .map((id) => roomMap.get(id))
            .filter((r): r is NonNullable<typeof r> => Boolean(r && !r.archived && r.type !== 'faculty_room'));
          const availableTypes = new Set(poolRooms.map((r) => r.type.toLowerCase()));
          for (const sub of state.subjects) {
            const reqType = (sub.requiredRoomType || 'classroom').toLowerCase();
            if (reqType !== 'classroom' && !availableTypes.has(reqType)) {
              issues.push({
                ruleId: 'BP_ROOM_TYPE_EQUIPMENT_MATCH',
                severity: 'warning',
                stage: 'blueprint',
                group: 'Resources',
                message: `${target.label} needs a ${sub.requiredRoomType} for ${sub.name}, but its room pool has none.`,
                entityRefs: [target.id, sub.subjectId],
                suggestedFixes: [{ label: `Assign ${sub.requiredRoomType}`, step: 3 }],
              });
            }
          }
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_MISSING_ROOM_ALLOCATION',
    severity: 'warning',
    stage: 'blueprint',
    evaluate(snapshot, state) {
      if (snapshot.rooms.filter((r) => !r.archived && r.type !== 'faculty_room').length === 0) {
        return [];
      }
      const issues: RuleIssue[] = [];
      const hierarchyNodes = state.hierarchyNodes ?? [];
      const hTargets = hierarchyNodes.filter(
        (n) => n.level === 'section' || n.level === 'batch',
      );
      const seen = new Set(hTargets.map((n) => n.id));
      const nodeTargets = [
        ...hTargets.map((n) => ({ id: n.id, label: n.label, level: n.level })),
        ...state.sections
          .filter((s) => !seen.has(s.sectionId))
          .map((s) => ({ id: s.sectionId, label: s.name, level: 'section' as const })),
      ];

      for (const target of nodeTargets) {
        const pool = getEffectiveNodeRooms(state, target.id);
        if (pool.effectiveRoomIds.length === 0) {
          issues.push({
            ruleId: 'BP_MISSING_ROOM_ALLOCATION',
            severity: 'warning',
            stage: 'blueprint',
            group: 'Resources',
            message: `${target.label} has no rooms assigned in its pool.`,
            entityRefs: [target.id],
            suggestedFixes: [{ label: 'Assign rooms', step: 3 }],
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_INSUFFICIENT_ROOM_CAPACITY',
    severity: 'error',
    stage: 'blueprint',
    evaluate(snapshot, state) {
      const issues: RuleIssue[] = [];
      const roomMap = new Map(snapshot.rooms.map((r) => [r.id, r]));
      const hierarchyNodes = state.hierarchyNodes ?? [];
      const maxSectionStrength = state.sections.reduce((max, s) => Math.max(max, s.strength), 0);

      for (const node of hierarchyNodes) {
        if (node.level !== 'section' && node.level !== 'batch') continue;
        const pool = getEffectiveNodeRooms(state, node.id);
        if (pool.effectiveRoomIds.length === 0) continue;
        const requiredCapacity = node.strength ?? maxSectionStrength;
        if (!requiredCapacity) continue;

        const maxRoomCap = pool.effectiveRoomIds.reduce((max, rid) => {
          const cap = roomMap.get(rid)?.capacity ?? 0;
          return Math.max(max, cap);
        }, 0);
        if (maxRoomCap > 0 && maxRoomCap < requiredCapacity) {
          issues.push({
            ruleId: 'BP_INSUFFICIENT_ROOM_CAPACITY',
            severity: 'error',
            stage: 'blueprint',
            group: 'Resources',
            message: `${node.label} requires capacity ${requiredCapacity}, but its largest assigned room seats ${maxRoomCap}.`,
            entityRefs: [node.id],
            suggestedFixes: [{ label: 'Assign larger room', step: 3 }],
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'BP_ROOM_RESERVATION_CONFLICT',
    severity: 'warning',
    stage: 'blueprint',
    evaluate(_snapshot, state) {
      const issues: RuleIssue[] = [];
      const hierarchyNodes = state.hierarchyNodes ?? [];
      const roomOwners = new Map<string, Array<{ id: string; label: string; level: string; secId: string | null }>>();

      for (const node of hierarchyNodes) {
        if (node.level !== 'section' && node.level !== 'batch') continue;
        const pool = getEffectiveNodeRooms(state, node.id);
        const secId = node.level === 'section' ? node.id : pool.parentSectionId;
        for (const roomId of pool.ownRoomIds) {
          const list = roomOwners.get(roomId) ?? [];
          list.push({ id: node.id, label: node.label, level: node.level, secId });
          roomOwners.set(roomId, list);
        }
      }

      for (const [roomId, owners] of roomOwners.entries()) {
        const distinctSecs = new Set(owners.map((o) => o.secId ?? o.id));
        if (distinctSecs.size > 1) {
          issues.push({
            ruleId: 'BP_ROOM_RESERVATION_CONFLICT',
            severity: 'warning',
            stage: 'blueprint',
            group: 'Resources',
            message: `Room ${roomId} is explicitly assigned to multiple unrelated sections/batches (${owners.map((o) => o.label).join(', ')}).`,
            entityRefs: [roomId, ...owners.map((o) => o.id)],
            suggestedFixes: [{ label: 'Resolve room conflict', step: 3 }],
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
      const roomMap = new Map(snapshot.rooms.map((r) => [r.id, r]));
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
      for (const [key, val] of Object.entries(state.overrides ?? {})) {
        if (!key.startsWith('nodeResources:') || !val || typeof val !== 'object') continue;
        const roomIds = (val as { roomIds?: unknown }).roomIds;
        if (!Array.isArray(roomIds)) continue;
        const nodeId = key.slice('nodeResources:'.length);
        for (const rid of roomIds) {
          if (typeof rid === 'string' && roomMap.get(rid)?.archived) {
            issues.push({
              ruleId: 'BP_ARCHIVED_RESOURCE_USED',
              severity: 'warning',
              stage: 'blueprint',
              group: 'Resources',
              message: `Assigned room ${roomMap.get(rid)?.name ?? rid} is archived.`,
              entityRefs: [nodeId, rid],
              suggestedFixes: [{ label: 'Remove archived room', step: 3 }],
            });
          }
        }
      }
      return issues;
    },
  },
];
