import type { BlueprintDocumentState } from '@slotly/ops';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import type { CanvasGraphNode } from '../api/canvas.api';
import { formatRoomType } from './drop-rules';

export type ResourceSubTab = 'subjects' | 'faculty' | 'rooms';

export interface ResourcePickerItem {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  department?: string;
  roomType?: string;
  selected: boolean;
  inherited: boolean;
  statusTone?: 'ok' | 'warn' | 'error';
}

export interface ResourceFilterState {
  search: string;
  department: string;
  roomType: string;
}

export interface IResourcePickerAdapter {
  readonly kind: ResourceSubTab;
  readonly label: string;
  readonly showRoomTypeFilter: boolean;
  getItems(filter: ResourceFilterState): ResourcePickerItem[];
  getDepartments(): string[];
  getRoomTypes(): string[];
  getSelectedCount(): number;
  toggleItem(id: string, nextSelected: boolean): void;
  selectAllVisible(visibleIds: string[]): void;
  clearAll(): void;
}

export abstract class BaseResourcePickerAdapter implements IResourcePickerAdapter {
  abstract readonly kind: ResourceSubTab;
  abstract readonly label: string;
  readonly showRoomTypeFilter: boolean = false;

  protected abstract buildAllItems(): ResourcePickerItem[];
  abstract toggleItem(id: string, nextSelected: boolean): void;
  abstract clearAll(): void;

  getItems(filter: ResourceFilterState): ResourcePickerItem[] {
    const q = filter.search.trim().toLowerCase();
    const filtered = this.buildAllItems().filter((item) => {
      if (filter.department && item.department !== filter.department) return false;
      if (this.showRoomTypeFilter && filter.roomType && item.roomType !== filter.roomType) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.meta.toLowerCase().includes(q) ||
        (item.department?.toLowerCase().includes(q) ?? false)
      );
    });

    // Selected items first (inherited or explicitly selected), then alphabetical
    return filtered.sort((a, b) => {
      if (a.selected !== b.selected) return a.selected ? -1 : 1;
      if (a.inherited !== b.inherited) return a.inherited ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
  }

  getDepartments(): string[] {
    const depts = new Set<string>();
    for (const item of this.buildAllItems()) {
      if (item.department) depts.add(item.department);
    }
    return Array.from(depts).sort((a, b) => a.localeCompare(b));
  }

  getRoomTypes(): string[] {
    if (!this.showRoomTypeFilter) return [];
    const types = new Set<string>();
    for (const item of this.buildAllItems()) {
      if (item.roomType) types.add(item.roomType);
    }
    return Array.from(types).sort((a, b) => a.localeCompare(b));
  }

  getSelectedCount(): number {
    return this.buildAllItems().filter((i) => i.selected).length;
  }

  selectAllVisible(visibleIds: string[]): void {
    const currentlySelected = new Set(
      this.buildAllItems()
        .filter((i) => i.selected)
        .map((i) => i.id),
    );
    for (const id of visibleIds) {
      if (!currentlySelected.has(id)) {
        this.toggleItem(id, true);
      }
    }
  }
}

export interface NodeResourceSelection {
  facultyIds?: string[];
  roomIds?: string[];
}

export function getNodeOverrideSelection(
  overrides: Record<string, unknown>,
  nodeId: string,
): NodeResourceSelection {
  const raw = overrides[`nodeResources:${nodeId}`];
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as NodeResourceSelection;
  return {
    facultyIds: Array.isArray(obj.facultyIds) ? obj.facultyIds : [],
    roomIds: Array.isArray(obj.roomIds) ? obj.roomIds : [],
  };
}

export function getAncestorInheritedIds(
  selectedNodeId: string | null,
  nodes: readonly CanvasGraphNode[],
  overrides: Record<string, unknown>,
): { facultyIds: Set<string>; roomIds: Set<string>; isChildNode: boolean } {
  const facultyIds = new Set<string>();
  const roomIds = new Set<string>();
  if (!selectedNodeId || selectedNodeId === 'inst') {
    return { facultyIds, roomIds, isChildNode: false };
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let cur = byId.get(selectedNodeId)?.parentId ?? null;
  const visited = new Set<string>();
  while (cur && !visited.has(cur)) {
    visited.add(cur);
    const sel = getNodeOverrideSelection(overrides, cur);
    for (const fid of sel.facultyIds ?? []) facultyIds.add(fid);
    for (const rid of sel.roomIds ?? []) roomIds.add(rid);
    cur = byId.get(cur)?.parentId ?? null;
  }
  return { facultyIds, roomIds, isChildNode: selectedNodeId !== 'inst' };
}

export type EnqueueBlueprintOp = (op: Record<string, unknown>) => void;

export class SubjectsPickerAdapter extends BaseResourcePickerAdapter {
  readonly kind = 'subjects' as const;
  readonly label = 'Subjects';

  constructor(
    private readonly subjectList: readonly ResourceRowDto[],
    private readonly state: BlueprintDocumentState,
    private readonly isChildNode: boolean,
    private readonly enqueueOp: EnqueueBlueprintOp,
  ) {
    super();
  }

  protected buildAllItems(): ResourcePickerItem[] {
    const selectedMap = new Map(this.state.subjects.map((s) => [s.subjectId, s]));
    return this.subjectList
      .filter((s) => !s.archivedAt)
      .map((sub) => {
        const active = selectedMap.get(sub._id);
        const periods = active?.periodsPerWeek ?? sub.periodsPerWeek ?? 3;
        const roomType = active?.requiredRoomType ?? sub.requiredRoomType ?? 'classroom';
        return {
          id: sub._id,
          title: `${sub.code ?? ''} · ${sub.name}`.replace(/^\s*·\s*/, ''),
          subtitle: `${periods}p/wk · ${formatRoomType(roomType)}`,
          meta: sub.department ?? '',
          department: sub.department,
          roomType,
          selected: Boolean(active),
          inherited: Boolean(active && this.isChildNode),
        };
      });
  }

  toggleItem(id: string, nextSelected: boolean): void {
    if (nextSelected) {
      const sub = this.subjectList.find((s) => s._id === id);
      if (!sub) return;
      this.enqueueOp({
        type: 'addSubject',
        subjectId: sub._id,
        code: sub.code ?? sub.name.slice(0, 6).toUpperCase(),
        name: sub.name,
        periodsPerWeek: sub.periodsPerWeek ?? 3,
        consecutivePeriods: sub.consecutivePeriods ?? 1,
        requiredRoomType: sub.requiredRoomType ?? 'classroom',
        requiredEquipment: sub.requiredEquipment ?? [],
        isRequired: true,
      });
    } else {
      const subEntry = this.state.subjects.find((s) => s.subjectId === id);
      if (subEntry?.assignedFacultyId) {
        this.enqueueOp({ type: 'assignFaculty', subjectId: id, facultyId: null });
      }
      if (subEntry?.assignedRoomId) {
        this.enqueueOp({ type: 'assignRoom', subjectId: id, roomId: null });
      }
      this.enqueueOp({ type: 'removeSubject', subjectId: id });
    }
  }

  clearAll(): void {
    for (const s of this.state.subjects) {
      this.toggleItem(s.subjectId, false);
    }
  }
}

export class FacultyPickerAdapter extends BaseResourcePickerAdapter {
  readonly kind = 'faculty' as const;
  readonly label = 'Faculty';

  constructor(
    private readonly facultyList: readonly ResourceRowDto[],
    private readonly state: BlueprintDocumentState,
    private readonly nodeId: string,
    private readonly inheritedIds: ReadonlySet<string>,
    private readonly enqueueOp: EnqueueBlueprintOp,
  ) {
    super();
  }

  private getExplicitIds(): Set<string> {
    const fromOverrides = getNodeOverrideSelection(this.state.overrides, this.nodeId).facultyIds ?? [];
    const fromAssigned = this.state.subjects
      .map((s) => s.assignedFacultyId)
      .filter((id): id is string => Boolean(id));
    return new Set([...fromOverrides, ...fromAssigned]);
  }

  private getWorkloadByFaculty(): Map<string, number> {
    const map = new Map<string, number>();
    for (const sub of this.state.subjects) {
      if (sub.assignedFacultyId) {
        map.set(sub.assignedFacultyId, (map.get(sub.assignedFacultyId) ?? 0) + sub.periodsPerWeek);
      }
    }
    return map;
  }

  protected buildAllItems(): ResourcePickerItem[] {
    const explicit = this.getExplicitIds();
    const workloadMap = this.getWorkloadByFaculty();
    return this.facultyList
      .filter((f) => !f.archivedAt)
      .map((f) => {
        const inherited = this.inheritedIds.has(f._id);
        const selected = explicit.has(f._id) || inherited;
        const currentLoad = workloadMap.get(f._id) ?? 0;
        const maxLoad = f.workload?.maxPeriods ?? 20;
        const statusTone: 'ok' | 'warn' | 'error' =
          currentLoad > maxLoad ? 'error' : currentLoad === maxLoad ? 'warn' : 'ok';

        return {
          id: f._id,
          title: f.name,
          subtitle: f.department ?? 'General',
          meta: `${currentLoad}/${maxLoad}p`,
          department: f.department,
          selected,
          inherited,
          statusTone,
        };
      });
  }

  toggleItem(id: string, nextSelected: boolean): void {
    const explicit = this.getExplicitIds();
    if (nextSelected) {
      explicit.add(id);
    } else {
      explicit.delete(id);
      for (const sub of this.state.subjects) {
        if (sub.assignedFacultyId === id) {
          this.enqueueOp({ type: 'assignFaculty', subjectId: sub.subjectId, facultyId: null });
        }
      }
    }
    const current = getNodeOverrideSelection(this.state.overrides, this.nodeId);
    this.enqueueOp({
      type: 'setProjectOverride',
      key: `nodeResources:${this.nodeId}`,
      value: { ...current, facultyIds: Array.from(explicit) },
    });
  }

  clearAll(): void {
    const explicit = this.getExplicitIds();
    for (const id of explicit) {
      for (const sub of this.state.subjects) {
        if (sub.assignedFacultyId === id) {
          this.enqueueOp({ type: 'assignFaculty', subjectId: sub.subjectId, facultyId: null });
        }
      }
    }
    const current = getNodeOverrideSelection(this.state.overrides, this.nodeId);
    this.enqueueOp({
      type: 'setProjectOverride',
      key: `nodeResources:${this.nodeId}`,
      value: { ...current, facultyIds: [] },
    });
  }
}

export class RoomsPickerAdapter extends BaseResourcePickerAdapter {
  readonly kind = 'rooms' as const;
  readonly label = 'Rooms';
  override readonly showRoomTypeFilter = true;

  constructor(
    private readonly roomList: readonly ResourceRowDto[],
    private readonly state: BlueprintDocumentState,
    private readonly nodeId: string,
    private readonly inheritedIds: ReadonlySet<string>,
    private readonly enqueueOp: EnqueueBlueprintOp,
  ) {
    super();
  }

  private getExplicitIds(): Set<string> {
    const fromOverrides = getNodeOverrideSelection(this.state.overrides, this.nodeId).roomIds ?? [];
    const fromAssigned = this.state.subjects
      .map((s) => s.assignedRoomId)
      .filter((id): id is string => Boolean(id));
    const fromFixed = this.state.sections
      .map((s) => s.fixedRoomId)
      .filter((id): id is string => Boolean(id));
    return new Set([...fromOverrides, ...fromAssigned, ...fromFixed]);
  }

  protected buildAllItems(): ResourcePickerItem[] {
    const explicit = this.getExplicitIds();
    return this.roomList
      .filter((r) => !r.archivedAt && r.type !== 'faculty_room')
      .map((r) => {
        const inherited = this.inheritedIds.has(r._id);
        const selected = explicit.has(r._id) || inherited;
        const roomType = r.type ?? 'classroom';
        return {
          id: r._id,
          title: r.number ? `${r.number} · ${r.name}` : r.name,
          subtitle: formatRoomType(roomType),
          meta: `Cap ${r.capacity ?? 0}`,
          department: r.ownerDepartment ?? r.department,
          roomType,
          selected,
          inherited,
        };
      });
  }

  toggleItem(id: string, nextSelected: boolean): void {
    const explicit = this.getExplicitIds();
    if (nextSelected) {
      explicit.add(id);
    } else {
      explicit.delete(id);
      for (const sub of this.state.subjects) {
        if (sub.assignedRoomId === id) {
          this.enqueueOp({ type: 'assignRoom', subjectId: sub.subjectId, roomId: null });
        }
      }
      for (const sec of this.state.sections) {
        if (sec.fixedRoomId === id) {
          this.enqueueOp({ type: 'setFixedRoom', sectionId: sec.sectionId, roomId: null });
        }
      }
    }
    const current = getNodeOverrideSelection(this.state.overrides, this.nodeId);
    this.enqueueOp({
      type: 'setProjectOverride',
      key: `nodeResources:${this.nodeId}`,
      value: { ...current, roomIds: Array.from(explicit) },
    });
  }

  clearAll(): void {
    const explicit = this.getExplicitIds();
    for (const id of explicit) {
      for (const sub of this.state.subjects) {
        if (sub.assignedRoomId === id) {
          this.enqueueOp({ type: 'assignRoom', subjectId: sub.subjectId, roomId: null });
        }
      }
      for (const sec of this.state.sections) {
        if (sec.fixedRoomId === id) {
          this.enqueueOp({ type: 'setFixedRoom', sectionId: sec.sectionId, roomId: null });
        }
      }
    }
    const current = getNodeOverrideSelection(this.state.overrides, this.nodeId);
    this.enqueueOp({
      type: 'setProjectOverride',
      key: `nodeResources:${this.nodeId}`,
      value: { ...current, roomIds: [] },
    });
  }
}

export function computeResourceCoverageWarnings(
  state: BlueprintDocumentState,
  selectedFacultyIds: readonly string[],
  selectedRoomIds: readonly string[],
  facultyList: readonly ResourceRowDto[],
  roomList: readonly ResourceRowDto[],
): string[] {
  const warnings: string[] = [];
  const sectionCount = Math.max(1, state.sections.length);
  const requiredPeriods = state.subjects.reduce((acc, s) => acc + s.periodsPerWeek, 0) * sectionCount;
  if (requiredPeriods === 0) return warnings;

  if (selectedFacultyIds.length > 0) {
    const facMap = new Map(facultyList.map((f) => [f._id, f]));
    const totalFacCapacity = selectedFacultyIds.reduce(
      (acc, id) => acc + (facMap.get(id)?.workload?.maxPeriods ?? 20),
      0,
    );
    if (totalFacCapacity < requiredPeriods) {
      warnings.push(
        `Selected faculty capacity (${totalFacCapacity}p/wk) is below required ${requiredPeriods}p/wk.`,
      );
    }
  }

  if (selectedRoomIds.length > 0) {
    const roomMap = new Map(roomList.map((r) => [r._id, r]));
    const validRooms = selectedRoomIds.filter((id) => roomMap.has(id)).length;
    const approxRoomCapacity = validRooms * 40;
    if (approxRoomCapacity < requiredPeriods) {
      warnings.push(
        `Selected rooms (${validRooms}) may not cover ${requiredPeriods}p/wk across sections.`,
      );
    }
  }

  return warnings;
}

export function computeAutoFillOps(
  state: BlueprintDocumentState,
  facultyList: readonly ResourceRowDto[],
  roomList: readonly ResourceRowDto[],
  preferredDepartment?: string,
): Array<{ type: 'assignFaculty' | 'assignRoom'; subjectId: string; id: string }> {
  const ops: Array<{ type: 'assignFaculty' | 'assignRoom'; subjectId: string; id: string }> = [];
  const load = new Map<string, number>();
  for (const s of state.subjects) {
    if (s.assignedFacultyId) {
      load.set(s.assignedFacultyId, (load.get(s.assignedFacultyId) ?? 0) + s.periodsPerWeek);
    }
  }

  const activeFaculty = facultyList.filter((f) => !f.archivedAt);
  const activeRooms = roomList.filter((r) => !r.archivedAt && r.type !== 'faculty_room');

  for (const sub of state.subjects) {
    if (!sub.assignedFacultyId) {
      const qualified = activeFaculty.filter((f) => f.qualifiedSubjectIds?.includes(sub.subjectId));
      const sorted = [...qualified].sort((a, b) => {
        const aPref = preferredDepartment && a.department === preferredDepartment ? 0 : 1;
        const bPref = preferredDepartment && b.department === preferredDepartment ? 0 : 1;
        if (aPref !== bPref) return aPref - bPref;
        return (load.get(a._id) ?? 0) - (load.get(b._id) ?? 0);
      });
      const chosen = sorted.find(
        (f) => (load.get(f._id) ?? 0) + sub.periodsPerWeek <= (f.workload?.maxPeriods ?? 20),
      );
      if (chosen) {
        load.set(chosen._id, (load.get(chosen._id) ?? 0) + sub.periodsPerWeek);
        ops.push({ type: 'assignFaculty', subjectId: sub.subjectId, id: chosen._id });
      }
    }

    if (!sub.assignedRoomId) {
      const reqType = (sub.requiredRoomType ?? 'classroom').toLowerCase();
      const matching = activeRooms.filter(
        (r) => reqType === 'classroom' || (r.type ?? 'classroom').toLowerCase() === reqType,
      );
      const sortedRooms = [...matching].sort((a, b) => {
        const aPref = preferredDepartment && (a.ownerDepartment ?? a.department) === preferredDepartment ? 0 : 1;
        const bPref = preferredDepartment && (b.ownerDepartment ?? b.department) === preferredDepartment ? 0 : 1;
        return aPref - bPref;
      });
      if (sortedRooms[0]) {
        ops.push({ type: 'assignRoom', subjectId: sub.subjectId, id: sortedRooms[0]._id });
      }
    }
  }

  return ops;
}
