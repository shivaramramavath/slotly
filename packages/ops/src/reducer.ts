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
    hierarchyNodes: [],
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
            electiveGroup: null,
          });
          const prevMissing = Array.isArray(state.missingRequiredSubjects)
            ? state.missingRequiredSubjects
            : [];
          state.missingRequiredSubjects = prevMissing.filter(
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
      case 'assignNodeRoom': {
        const node = (state.hierarchyNodes ?? []).find((n) => n.id === op.nodeId);
        const isSection = state.sections.some((s) => s.sectionId === op.nodeId);
        const effectiveLevel = node?.level ?? (isSection ? 'section' : op.nodeLevel);
        if (effectiveLevel !== 'section' && effectiveLevel !== 'batch') {
          break;
        }
        const key = `nodeResources:${op.nodeId}`;
        const prev = (state.overrides[key] as Record<string, unknown> | undefined) ?? {};
        const prevRooms = Array.isArray(prev.roomIds) ? (prev.roomIds as string[]) : [];
        if (!prevRooms.includes(op.roomId)) {
          state.overrides[key] = { ...prev, roomIds: [...prevRooms, op.roomId] };
          inverseOps.unshift({
            ...invMeta,
            type: 'removeNodeRoom',
            nodeId: op.nodeId,
            nodeLevel: effectiveLevel,
            roomId: op.roomId,
          });
          touched.add(op.nodeId);
        }
        break;
      }
      case 'removeNodeRoom': {
        const node = (state.hierarchyNodes ?? []).find((n) => n.id === op.nodeId);
        const isSection = state.sections.some((s) => s.sectionId === op.nodeId);
        const effectiveLevel = node?.level ?? (isSection ? 'section' : op.nodeLevel);
        if (effectiveLevel !== 'section' && effectiveLevel !== 'batch') {
          break;
        }
        const key = `nodeResources:${op.nodeId}`;
        const prev = (state.overrides[key] as Record<string, unknown> | undefined) ?? {};
        const prevRooms = Array.isArray(prev.roomIds) ? (prev.roomIds as string[]) : [];
        if (prevRooms.includes(op.roomId)) {
          state.overrides[key] = { ...prev, roomIds: prevRooms.filter((id) => id !== op.roomId) };
          inverseOps.unshift({
            ...invMeta,
            type: 'assignNodeRoom',
            nodeId: op.nodeId,
            nodeLevel: effectiveLevel,
            roomId: op.roomId,
          });
          touched.add(op.nodeId);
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
        let nextValue = op.value;
        if (op.key.startsWith('nodeResources:') && nextValue && typeof nextValue === 'object') {
          const targetNodeId = op.key.slice('nodeResources:'.length);
          const node = (state.hierarchyNodes ?? []).find((n) => n.id === targetNodeId);
          const isSection = state.sections.some((s) => s.sectionId === targetNodeId);
          if (targetNodeId === 'inst' || node?.level === 'institution') {
            nextValue = {};
          } else {
            const isRoomCapable =
              isSection ||
              node?.level === 'department' ||
              node?.level === 'section' ||
              node?.level === 'batch';
            if (!isRoomCapable) {
              const obj = nextValue as Record<string, unknown>;
              if (Array.isArray(obj.roomIds) && obj.roomIds.length > 0) {
                nextValue = { ...obj, roomIds: [] };
              }
            }
          }
        }
        inverseOps.unshift({
          ...invMeta,
          type: 'setProjectOverride',
          key: op.key,
          value: state.overrides[op.key],
        });
        if (nextValue === undefined) {
          delete state.overrides[op.key];
        } else {
          state.overrides[op.key] = nextValue;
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
      case 'addHierarchyNode': {
        const nodes = (state.hierarchyNodes ??= []);
        if (!nodes.some((n) => n.id === op.nodeId)) {
          nodes.push({
            id: op.nodeId,
            level: op.level,
            label: op.label,
            parentId: op.parentId,
            ...(op.strength !== undefined ? { strength: op.strength } : {}),
          });
          if (op.level === 'section' && !state.sections.some((s) => s.sectionId === op.nodeId)) {
            state.sections.push({
              sectionId: op.nodeId,
              name: op.label,
              strength: op.strength ?? 60,
              fixedRoomId: null,
              batches: [],
            });
          }
          inverseOps.unshift({ ...invMeta, type: 'removeHierarchyNode', nodeId: op.nodeId });
          touched.add(op.nodeId);
          touched.add(op.parentId);
        }
        break;
      }
      case 'renameHierarchyNode': {
        const nodes = (state.hierarchyNodes ??= []);
        const node = nodes.find((n) => n.id === op.nodeId);
        if (node) {
          inverseOps.unshift({
            ...invMeta,
            type: 'renameHierarchyNode',
            nodeId: node.id,
            label: node.label,
          });
          node.label = op.label;
          if (node.level === 'section') {
            const sec = state.sections.find((s) => s.sectionId === op.nodeId);
            if (sec) sec.name = op.label;
          }
          touched.add(node.id);
        } else {
          const sec = state.sections.find((s) => s.sectionId === op.nodeId);
          if (sec) {
            inverseOps.unshift({
              ...invMeta,
              type: 'renameHierarchyNode',
              nodeId: sec.sectionId,
              label: sec.name,
            });
            sec.name = op.label;
            touched.add(sec.sectionId);
          }
        }
        break;
      }
      case 'moveHierarchyNode': {
        const nodes = (state.hierarchyNodes ??= []);
        const node = nodes.find((n) => n.id === op.nodeId);
        if (node && node.parentId) {
          inverseOps.unshift({
            ...invMeta,
            type: 'moveHierarchyNode',
            nodeId: node.id,
            newParentId: node.parentId,
          });
          touched.add(node.parentId);
          node.parentId = op.newParentId;
          touched.add(node.id);
          touched.add(op.newParentId);
        }
        break;
      }
      case 'duplicateHierarchyNode': {
        const nodes = (state.hierarchyNodes ??= []);
        const src = nodes.find((n) => n.id === op.sourceNodeId);
        if (src && !nodes.some((n) => n.id === op.newNodeId)) {
          nodes.push({
            id: op.newNodeId,
            level: src.level,
            label: op.newLabel,
            parentId: src.parentId,
            ...(src.strength !== undefined ? { strength: src.strength } : {}),
          });
          if (src.level === 'section') {
            const srcSec = state.sections.find((s) => s.sectionId === src.id);
            state.sections.push({
              sectionId: op.newNodeId,
              name: op.newLabel,
              strength: srcSec?.strength ?? src.strength ?? 60,
              fixedRoomId: srcSec?.fixedRoomId ?? null,
              batches: [],
            });
          }
          inverseOps.unshift({ ...invMeta, type: 'removeHierarchyNode', nodeId: op.newNodeId });
          touched.add(op.newNodeId);
        } else {
          const srcSec = state.sections.find((s) => s.sectionId === op.sourceNodeId);
          if (srcSec && !state.sections.some((s) => s.sectionId === op.newNodeId)) {
            state.sections.push({
              sectionId: op.newNodeId,
              name: op.newLabel,
              strength: srcSec.strength,
              fixedRoomId: srcSec.fixedRoomId,
              batches: [],
            });
            inverseOps.unshift({ ...invMeta, type: 'removeSection', sectionId: op.newNodeId });
            touched.add(op.newNodeId);
          }
        }
        break;
      }
      case 'removeHierarchyNode': {
        const nodes = (state.hierarchyNodes ??= []);
        const toRemove = new Set<string>([op.nodeId]);
        let added = true;
        while (added) {
          added = false;
          for (const n of nodes) {
            if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
              toRemove.add(n.id);
              added = true;
            }
          }
        }
        const removedNodes = nodes.filter((n) => toRemove.has(n.id));
        state.hierarchyNodes = nodes.filter((n) => !toRemove.has(n.id));
        state.sections = state.sections.filter((s) => !toRemove.has(s.sectionId));
        for (const rn of removedNodes) {
          if (rn.parentId) {
            inverseOps.unshift({
              ...invMeta,
              type: 'addHierarchyNode',
              nodeId: rn.id,
              level: rn.level as 'department' | 'program' | 'year' | 'semester' | 'section' | 'batch',
              label: rn.label,
              parentId: rn.parentId,
              strength: rn.strength,
            });
          }
          touched.add(rn.id);
        }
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

export interface NodeRoomPoolResolution {
  ownRoomIds: string[];
  inheritedRoomIds: string[];
  effectiveRoomIds: string[];
  parentSectionId: string | null;
}

/**
 * Resolves room allocation for a node following centralized room rules:
 * - Only Section and Batch nodes may hold room assignments.
 * - Batch nodes inherit eligible rooms from their parent Section node without mutating it.
 */
export function getEffectiveNodeRooms(
  state: BlueprintDocumentState,
  nodeId: string,
): NodeRoomPoolResolution {
  const nodes = state.hierarchyNodes ?? [];
  const node = nodes.find((n) => n.id === nodeId);
  const isSection = state.sections.some((s) => s.sectionId === nodeId);
  const effectiveLevel = node?.level ?? (isSection ? 'section' : null);

  if (effectiveLevel !== 'section' && effectiveLevel !== 'batch') {
    return { ownRoomIds: [], inheritedRoomIds: [], effectiveRoomIds: [], parentSectionId: null };
  }

  const readRoomIds = (id: string): string[] => {
    const raw = state.overrides?.[`nodeResources:${id}`] as { roomIds?: unknown } | undefined;
    return Array.isArray(raw?.roomIds) ? (raw.roomIds as string[]) : [];
  };

  const ownRoomIds = readRoomIds(nodeId);
  if (effectiveLevel === 'section') {
    return {
      ownRoomIds,
      inheritedRoomIds: [],
      effectiveRoomIds: Array.from(new Set(ownRoomIds)),
      parentSectionId: null,
    };
  }

  // Find ancestor section node for batch
  let parentSectionId: string | null = null;
  let cursor = node?.parentId ?? null;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const anc = nodes.find((n) => n.id === cursor);
    if (!anc) break;
    if (anc.level === 'section') {
      parentSectionId = anc.id;
      break;
    }
    cursor = anc.parentId ?? null;
  }
  if (!parentSectionId) {
    const fallbackSec =
      nodes.find((n) => n.level === 'section')?.id ?? state.sections[0]?.sectionId ?? null;
    parentSectionId = fallbackSec;
  }

  const inheritedRoomIds = parentSectionId ? readRoomIds(parentSectionId) : [];
  return {
    ownRoomIds,
    inheritedRoomIds,
    effectiveRoomIds: Array.from(new Set([...ownRoomIds, ...inheritedRoomIds])),
    parentSectionId,
  };
}

/**
 * Safely migrates legacy subject-level `assignedRoomId`, section-level `fixedRoomId`,
 * and any prohibited non-Section/non-Batch `nodeResources:*.roomIds` into Section room pools
 * without losing existing room allocations.
 */
export function migrateLegacyRoomAssignments(rawState: BlueprintDocumentState): {
  state: BlueprintDocumentState;
  migrated: boolean;
} {
  const state = structuredClone(rawState);
  const legacyRoomIds = new Set<string>();
  let migrated = false;

  for (const sub of state.subjects as Array<
    BlueprintDocumentState['subjects'][number] & {
      assignedRoomId?: string | null;
      roomAssignSource?: string;
    }
  >) {
    if (sub.assignedRoomId) {
      legacyRoomIds.add(sub.assignedRoomId);
      migrated = true;
    }
    if ('assignedRoomId' in sub) {
      delete sub.assignedRoomId;
      migrated = true;
    }
    if ('roomAssignSource' in sub) {
      delete sub.roomAssignSource;
      migrated = true;
    }
  }

  for (const sec of state.sections) {
    if (sec.fixedRoomId) {
      const key = `nodeResources:${sec.sectionId}`;
      const existing = (state.overrides[key] as Record<string, unknown> | undefined) ?? {};
      const prevRooms = Array.isArray(existing.roomIds) ? (existing.roomIds as string[]) : [];
      state.overrides[key] = {
        ...existing,
        roomIds: Array.from(new Set([...prevRooms, sec.fixedRoomId])),
      };
      sec.fixedRoomId = null;
      migrated = true;
    }
  }

  // Migrate any roomIds stored on non-section/non-batch nodes (e.g. sem_default or semester)
  const nodes = state.hierarchyNodes ?? [];
  for (const [k, v] of Object.entries(state.overrides ?? {})) {
    if (!k.startsWith('nodeResources:') || !v || typeof v !== 'object') continue;
    const targetId = k.slice('nodeResources:'.length);
    const node = nodes.find((n) => n.id === targetId);
    const isSection = state.sections.some((s) => s.sectionId === targetId);
    const level = node?.level ?? (isSection ? 'section' : null);
    if (level !== 'department' && level !== 'section' && level !== 'batch') {
      const obj = v as { roomIds?: unknown };
      if (Array.isArray(obj.roomIds) && obj.roomIds.length > 0) {
        for (const rid of obj.roomIds) {
          if (typeof rid === 'string') legacyRoomIds.add(rid);
        }
        state.overrides[k] = { ...obj, roomIds: [] };
        migrated = true;
      }
    }
  }

  if (legacyRoomIds.size > 0) {
    const sectionTargets = state.sections.map((s) => s.sectionId);
    if (sectionTargets.length === 0) {
      const firstSec = nodes.find((n) => n.level === 'section');
      if (firstSec) sectionTargets.push(firstSec.id);
    }
    for (const secId of sectionTargets) {
      const key = `nodeResources:${secId}`;
      const existing = (state.overrides[key] as Record<string, unknown> | undefined) ?? {};
      const prevRooms = Array.isArray(existing.roomIds) ? (existing.roomIds as string[]) : [];
      state.overrides[key] = {
        ...existing,
        roomIds: Array.from(new Set([...prevRooms, ...legacyRoomIds])),
      };
    }
  }

  return { state, migrated };
}
