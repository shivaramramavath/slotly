import { resolveNodeResources, type BlueprintDocumentState, type ResourceInheritanceStatus } from '@slotly/ops';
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
  inheritanceStatus?: ResourceInheritanceStatus;
  sourceLabel?: string;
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
  hasOverrides?(): boolean;
  resetToInherited?(): void;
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
  const selectedLevel = byId.get(selectedNodeId)?.level;
  let cur = byId.get(selectedNodeId)?.parentId ?? null;
  const visited = new Set<string>();
  while (cur && !visited.has(cur)) {
    visited.add(cur);
    const ancNode = byId.get(cur);
    const sel = getNodeOverrideSelection(overrides, cur);
    for (const fid of sel.facultyIds ?? []) facultyIds.add(fid);
    if (selectedLevel === 'batch' && ancNode?.level === 'section') {
      for (const rid of sel.roomIds ?? []) roomIds.add(rid);
    }
    cur = ancNode?.parentId ?? null;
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
    const resolved = resolveNodeResources(this.state, this.nodeId);
    const resolvedMap = new Map(resolved.faculty.map((r) => [r.id, r]));
    const explicit = this.getExplicitIds();
    const workloadMap = this.getWorkloadByFaculty();
    return this.facultyList
      .filter((f) => !f.archivedAt)
      .map((f) => {
        const resEntry = resolvedMap.get(f._id);
        const inherited = this.inheritedIds.has(f._id) || resEntry?.status === 'INHERITED';
        const isDisabled = resEntry?.status === 'DISABLED';
        const selected = !isDisabled && (explicit.has(f._id) || inherited || Boolean(resEntry));
        const currentLoad = workloadMap.get(f._id) ?? 0;
        const maxLoad = f.workload?.maxPeriods ?? 20;
        const statusTone: 'ok' | 'warn' | 'error' =
          currentLoad > maxLoad ? 'error' : currentLoad === maxLoad ? 'warn' : 'ok';
        const inheritanceStatus: ResourceInheritanceStatus | undefined = isDisabled
          ? 'DISABLED'
          : resEntry?.status ?? (explicit.has(f._id) ? 'LOCAL' : undefined);

        return {
          id: f._id,
          title: f.name,
          subtitle: `${f.department ?? 'General'}${
            resEntry && inheritanceStatus === 'INHERITED' ? ` · From ${resEntry.sourceLabel}` : ''
          }`,
          meta: `${currentLoad}/${maxLoad}p`,
          department: f.department,
          selected,
          inherited,
          inheritanceStatus,
          sourceLabel: resEntry?.sourceLabel,
          statusTone,
        };
      });
  }

  hasOverrides(): boolean {
    const sel = getNodeOverrideSelection(this.state.overrides, this.nodeId) as {
      facultyIds?: string[];
      disabledFacultyIds?: string[];
    };
    return (
      this.nodeId !== 'inst' &&
      ((sel.facultyIds?.length ?? 0) > 0 || (sel.disabledFacultyIds?.length ?? 0) > 0)
    );
  }

  resetToInherited(): void {
    const current = getNodeOverrideSelection(this.state.overrides, this.nodeId);
    this.enqueueOp({
      type: 'setProjectOverride',
      key: `nodeResources:${this.nodeId}`,
      value: { ...current, facultyIds: [], disabledFacultyIds: [] },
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
    private readonly nodeLevel:
      | 'institution'
      | 'department'
      | 'program'
      | 'year'
      | 'semester'
      | 'section'
      | 'batch' = 'section',
  ) {
    super();
  }

  private getExplicitIds(): Set<string> {
    const fromOverrides = getNodeOverrideSelection(this.state.overrides, this.nodeId).roomIds ?? [];
    return new Set(fromOverrides);
  }

  protected buildAllItems(): ResourcePickerItem[] {
    const resolved = resolveNodeResources(this.state, this.nodeId);
    const resolvedMap = new Map(resolved.rooms.map((r) => [r.id, r]));
    const explicit = this.getExplicitIds();
    return this.roomList
      .filter((r) => !r.archivedAt && r.type !== 'faculty_room')
      .map((r) => {
        const resEntry = resolvedMap.get(r._id);
        const inherited = this.inheritedIds.has(r._id) || resEntry?.status === 'INHERITED';
        const isDisabled = resEntry?.status === 'DISABLED';
        const selected = !isDisabled && (explicit.has(r._id) || inherited || Boolean(resEntry));
        const roomType = r.type ?? 'classroom';
        const equipment = (r as { equipment?: string[] }).equipment;
        const equipSummary = equipment?.length ? ` · ${equipment.slice(0, 2).join(', ')}` : '';
        const inheritanceStatus: ResourceInheritanceStatus | undefined = isDisabled
          ? 'DISABLED'
          : resEntry?.status ?? (explicit.has(r._id) ? 'LOCAL' : undefined);
        return {
          id: r._id,
          title: r.number ? `${r.number} · ${r.name}` : r.name,
          subtitle: `${formatRoomType(roomType)}${r.building ? ` · ${r.building}` : ''}${
            resEntry && inheritanceStatus === 'INHERITED' ? ` · From ${resEntry.sourceLabel}` : ''
          }`,
          meta: `Cap ${r.capacity ?? 0}${equipSummary}`,
          department: r.ownerDepartment ?? r.department,
          roomType,
          selected,
          inherited,
          inheritanceStatus,
          sourceLabel: resEntry?.sourceLabel,
        };
      });
  }

  hasOverrides(): boolean {
    const sel = getNodeOverrideSelection(this.state.overrides, this.nodeId) as {
      roomIds?: string[];
      disabledRoomIds?: string[];
    };
    return (
      this.nodeId !== 'inst' &&
      ((sel.roomIds?.length ?? 0) > 0 || (sel.disabledRoomIds?.length ?? 0) > 0)
    );
  }

  resetToInherited(): void {
    const current = getNodeOverrideSelection(this.state.overrides, this.nodeId);
    this.enqueueOp({
      type: 'setProjectOverride',
      key: `nodeResources:${this.nodeId}`,
      value: { ...current, roomIds: [], disabledRoomIds: [] },
    });
  }

  toggleItem(id: string, nextSelected: boolean): void {
    if (this.nodeLevel === 'section' || this.nodeLevel === 'batch') {
      if (nextSelected) {
        this.enqueueOp({
          type: 'assignNodeRoom',
          nodeId: this.nodeId,
          nodeLevel: this.nodeLevel,
          roomId: id,
        });
      } else {
        this.enqueueOp({
          type: 'removeNodeRoom',
          nodeId: this.nodeId,
          nodeLevel: this.nodeLevel,
          roomId: id,
        });
      }
      return;
    }

    if (this.nodeLevel === 'department') {
      const explicit = this.getExplicitIds();
      if (nextSelected) explicit.add(id);
      else explicit.delete(id);
      const current = getNodeOverrideSelection(this.state.overrides, this.nodeId);
      this.enqueueOp({
        type: 'setProjectOverride',
        key: `nodeResources:${this.nodeId}`,
        value: { ...current, roomIds: Array.from(explicit) },
      });
    }
  }

  clearAll(): void {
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
  _roomList: readonly ResourceRowDto[],
  preferredDepartment?: string,
): Array<{ type: 'assignFaculty'; subjectId: string; id: string }> {
  const ops: Array<{ type: 'assignFaculty'; subjectId: string; id: string }> = [];
  const load = new Map<string, number>();
  for (const s of state.subjects) {
    if (s.assignedFacultyId) {
      load.set(s.assignedFacultyId, (load.get(s.assignedFacultyId) ?? 0) + s.periodsPerWeek);
    }
  }

  const activeFaculty = facultyList.filter((f) => !f.archivedAt);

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
  }

  return ops;
}
