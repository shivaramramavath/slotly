import {
  CURRENT_OP_SCHEMA_VERSION,
  type BlueprintDocumentState,
  type BlueprintOp,
  type BlueprintSection,
} from './types.js';

export interface ApplyBlueprintOpsResult {
  state: BlueprintDocumentState;
  inverseOps: BlueprintOp[];
  touchedNodeIds: string[];
}

export function createEmptyBlueprintState(): BlueprintDocumentState {
  return {
    rev: 0,
    scope: {
      departmentIds: [],
      programIds: [],
      yearOfStudy: '3rd Year',
      semester: '5th Semester',
      academicYear: '2026–2027',
      term: 'Autumn 2026',
    },
    sections: [],
    curriculumSource: 'existing',
    subjects: [],
    missingRequiredSubjects: [],
    overrides: {},
    advanced: {
      maxTeachingPeriodsPerDay: 5,
      maxConsecutivePeriods: 3,
      minBreakBetweenSessions: 1,
      maxPeriodsPerSectionPerDay: 6,
    },
    layoutPositions: {},
  };
}

export function upcastBlueprintOp(op: BlueprintOp): BlueprintOp {
  return {
    ...op,
    schemaVersion: CURRENT_OP_SCHEMA_VERSION,
  };
}

function cloneState(s: BlueprintDocumentState): BlueprintDocumentState {
  return structuredClone(s);
}

export function applyBlueprintOps(
  initialState: BlueprintDocumentState,
  ops: readonly BlueprintOp[],
): ApplyBlueprintOpsResult {
  const state = cloneState(initialState);
  const inverseOps: BlueprintOp[] = [];
  const touched = new Set<string>();

  for (const raw of ops) {
    const op = upcastBlueprintOp(raw);
    const invMeta = {
      opId: `inv_${op.opId}`,
      schemaVersion: CURRENT_OP_SCHEMA_VERSION,
      actorId: op.actorId,
      ts: op.ts,
    };

    switch (op.type) {
      case 'setScope': {
        inverseOps.unshift({ ...invMeta, type: 'setScope', scope: state.scope });
        state.scope = { ...op.scope };
        touched.add('scope');
        break;
      }
      case 'setStrength': {
        const sec = state.sections.find((s) => s.sectionId === op.sectionId);
        if (sec) {
          inverseOps.unshift({
            ...invMeta,
            type: 'setStrength',
            sectionId: sec.sectionId,
            strength: sec.strength,
          });
          sec.strength = op.strength;
          touched.add(sec.sectionId);
        }
        break;
      }
      case 'addSection': {
        if (!state.sections.some((s) => s.sectionId === op.sectionId)) {
          state.sections.push({
            sectionId: op.sectionId,
            name: op.name,
            strength: op.strength,
            previousStrength: op.previousStrength,
            fixedRoomId: null,
            batches: [],
          });
          inverseOps.unshift({
            ...invMeta,
            type: 'removeSection',
            sectionId: op.sectionId,
          });
          touched.add(op.sectionId);
        }
        break;
      }
      case 'removeSection': {
        const idx = state.sections.findIndex((s) => s.sectionId === op.sectionId);
        if (idx >= 0) {
          const removed = state.sections[idx]!;
          state.sections.splice(idx, 1);
          inverseOps.unshift({
            ...invMeta,
            type: 'addSection',
            sectionId: removed.sectionId,
            name: removed.name,
            strength: removed.strength,
            previousStrength: removed.previousStrength,
          });
          touched.add(op.sectionId);
        }
        break;
      }
      case 'renameSection': {
        const sec = state.sections.find((s) => s.sectionId === op.sectionId);
        if (sec) {
          inverseOps.unshift({
            ...invMeta,
            type: 'renameSection',
            sectionId: sec.sectionId,
            name: sec.name,
          });
          sec.name = op.name;
          touched.add(sec.sectionId);
        }
        break;
      }
      case 'splitSection': {
        const idx = state.sections.findIndex((s) => s.sectionId === op.sourceSectionId);
        if (idx >= 0) {
          const orig = state.sections[idx]!;
          state.sections.splice(
            idx,
            1,
            ...op.targetSections.map<BlueprintSection>((t) => ({
              sectionId: t.sectionId,
              name: t.name,
              strength: t.strength,
              fixedRoomId: null,
              batches: [],
            })),
          );
          inverseOps.unshift({
            ...invMeta,
            type: 'mergeSections',
            sourceSectionIds: op.targetSections.map((t) => t.sectionId),
            targetSectionId: orig.sectionId,
            name: orig.name,
          });
          touched.add(orig.sectionId);
        }
        break;
      }
      case 'mergeSections': {
        const sources = state.sections.filter((s) =>
          op.sourceSectionIds.includes(s.sectionId),
        );
        if (sources.length >= 2) {
          const totalStrength = sources.reduce((acc, s) => acc + s.strength, 0);
          state.sections = state.sections.filter(
            (s) => !op.sourceSectionIds.includes(s.sectionId),
          );
          state.sections.push({
            sectionId: op.targetSectionId,
            name: op.name,
            strength: totalStrength,
            fixedRoomId: null,
            batches: [],
          });
          inverseOps.unshift({
            ...invMeta,
            type: 'splitSection',
            sourceSectionId: op.targetSectionId,
            targetSections: sources.map((s) => ({
              sectionId: s.sectionId,
              name: s.name,
              strength: s.strength,
            })),
          });
          touched.add(op.targetSectionId);
        }
        break;
      }
      case 'addBatch': {
        const sec = state.sections.find((s) => s.sectionId === op.sectionId);
        if (sec && !sec.batches.some((b) => b.batchId === op.batchId)) {
          sec.batches.push({ batchId: op.batchId, name: op.name, strength: op.strength });
          touched.add(sec.sectionId);
        }
        break;
      }
      case 'setCurriculumSource': {
        inverseOps.unshift({
          ...invMeta,
          type: 'setCurriculumSource',
          source: state.curriculumSource,
        });
        state.curriculumSource = op.source;
        touched.add('curriculum');
        break;
      }
      case 'addSubject': {
        if (!state.subjects.some((s) => s.subjectId === op.subjectId)) {
          state.subjects.push({
            subjectId: op.subjectId,
            code: op.code,
            name: op.name,
            periodsPerWeek: op.periodsPerWeek,
            consecutivePeriods: op.consecutivePeriods,
            requiredRoomType: op.requiredRoomType,
            requiredEquipment: op.requiredEquipment,
            isRequired: op.isRequired,
            assignedFacultyId: null,
            assignedRoomId: null,
            electiveGroup: null,
          });
          state.missingRequiredSubjects = state.missingRequiredSubjects.filter(
            (m) => m.toLowerCase() !== op.name.toLowerCase() && m !== op.subjectId,
          );
          inverseOps.unshift({
            ...invMeta,
            type: 'removeSubject',
            subjectId: op.subjectId,
          });
          touched.add(op.subjectId);
        }
        break;
      }
      case 'removeSubject': {
        const idx = state.subjects.findIndex((s) => s.subjectId === op.subjectId);
        if (idx >= 0) {
          const removed = state.subjects[idx]!;
          state.subjects.splice(idx, 1);
          inverseOps.unshift({
            ...invMeta,
            type: 'addSubject',
            subjectId: removed.subjectId,
            code: removed.code,
            name: removed.name,
            periodsPerWeek: removed.periodsPerWeek,
            consecutivePeriods: removed.consecutivePeriods,
            requiredRoomType: removed.requiredRoomType,
            requiredEquipment: removed.requiredEquipment,
            isRequired: removed.isRequired,
          });
          touched.add(op.subjectId);
        }
        break;
      }
      case 'setPeriodsPerWeek': {
        const sub = state.subjects.find((s) => s.subjectId === op.subjectId);
        if (sub) {
          inverseOps.unshift({
            ...invMeta,
            type: 'setPeriodsPerWeek',
            subjectId: sub.subjectId,
            periodsPerWeek: sub.periodsPerWeek,
          });
          sub.periodsPerWeek = op.periodsPerWeek;
          touched.add(sub.subjectId);
        }
        break;
      }
      case 'assignFaculty': {
        const sub = state.subjects.find((s) => s.subjectId === op.subjectId);
        if (sub) {
          inverseOps.unshift({
            ...invMeta,
            type: 'assignFaculty',
            subjectId: sub.subjectId,
            facultyId: sub.assignedFacultyId,
            source: sub.facultyAssignSource ?? 'manual',
          });
          sub.assignedFacultyId = op.facultyId;
          sub.facultyAssignSource = op.source;
          touched.add(sub.subjectId);
        }
        break;
      }
      case 'assignRoom': {
        const sub = state.subjects.find((s) => s.subjectId === op.subjectId);
        if (sub) {
          inverseOps.unshift({
            ...invMeta,
            type: 'assignRoom',
            subjectId: sub.subjectId,
            roomId: sub.assignedRoomId,
            source: sub.roomAssignSource ?? 'manual',
          });
          sub.assignedRoomId = op.roomId;
          sub.roomAssignSource = op.source;
          touched.add(sub.subjectId);
        }
        break;
      }
      case 'setFixedRoom': {
        const sec = state.sections.find((s) => s.sectionId === op.sectionId);
        if (sec) {
          inverseOps.unshift({
            ...invMeta,
            type: 'setFixedRoom',
            sectionId: sec.sectionId,
            roomId: sec.fixedRoomId,
          });
          sec.fixedRoomId = op.roomId;
          touched.add(sec.sectionId);
        }
        break;
      }
      case 'setElectiveGroup': {
        const sub = state.subjects.find((s) => s.subjectId === op.subjectId);
        if (sub) {
          inverseOps.unshift({
            ...invMeta,
            type: 'setElectiveGroup',
            subjectId: sub.subjectId,
            electiveGroup: sub.electiveGroup,
          });
          sub.electiveGroup = op.electiveGroup;
          touched.add(sub.subjectId);
        }
        break;
      }
      case 'setProjectOverride': {
        inverseOps.unshift({
          ...invMeta,
          type: 'setProjectOverride',
          key: op.key,
          value: state.overrides[op.key],
        });
        if (op.value === undefined) {
          delete state.overrides[op.key];
        } else {
          state.overrides[op.key] = op.value;
        }
        touched.add('overrides');
        break;
      }
      case 'setAdvanced': {
        inverseOps.unshift({
          ...invMeta,
          type: 'setAdvanced',
          patch: { ...state.advanced },
        });
        state.advanced = { ...state.advanced, ...op.patch };
        touched.add('advanced');
        break;
      }
      case 'createNodeLayout': {
        const prev = state.layoutPositions[op.nodeId];
        if (prev) {
          inverseOps.unshift({
            ...invMeta,
            type: 'createNodeLayout',
            nodeId: op.nodeId,
            x: prev.x,
            y: prev.y,
          });
        }
        state.layoutPositions[op.nodeId] = { x: op.x, y: op.y };
        touched.add(op.nodeId);
        break;
      }
    }
    state.rev += 1;
  }

  return {
    state,
    inverseOps,
    touchedNodeIds: [...touched],
  };
}
