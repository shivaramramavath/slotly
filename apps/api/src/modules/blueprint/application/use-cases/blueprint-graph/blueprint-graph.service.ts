import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  buildLevelConfigsFromStructure,
  type BlueprintDocumentState,
  type HierarchyLevelConfig,
  type HierarchyLevelKey,
} from '@slotly/ops';
import {
  evaluateBlueprint,
  evaluateNodeHealth,
  type NodeStatusTone,
  type RuleIssue,
  type ValidationSnapshot,
} from '@slotly/validation';
import { PROJECTS_TOKENS, type IProjectsRepository } from '../../../../projects/index.js';
import {
  BLUEPRINT_TOKENS,
  type IBlueprintCache,
  type IBlueprintRepository,
} from '../../interfaces/blueprint.ports.js';

export interface CanvasGraphNodeDto {
  id: string;
  level: HierarchyLevelKey;
  label: string;
  summary: string;
  status: NodeStatusTone;
  progress: number | null;
  blockingCount: number;
  warningCount: number;
  parentId: string | null;
  childCount: number;
  optional: boolean;
  strength?: number;
}

export interface CanvasGraphEdgeDto {
  id: string;
  source: string;
  target: string;
  optional: boolean;
}

export interface CanvasPaletteItemDto extends HierarchyLevelConfig {
  count: number;
}

export interface CanvasGraphDto {
  blueprintId: string;
  projectId: string;
  projectName: string;
  projectStatus: string;
  rev: number;
  etag: string;
  workflow: Array<{ key: string; label: string; status: 'done' | 'current' | 'pending' }>;
  levels: CanvasPaletteItemDto[];
  nodes: CanvasGraphNodeDto[];
  edges: CanvasGraphEdgeDto[];
  positions: Record<string, { x: number; y: number }>;
  collapsedNodeIds: string[];
  readiness: {
    percent: number;
    blocking: number;
    warnings: number;
    rev: number;
    stale: boolean;
  };
}

@Injectable()
export class BlueprintGraphService {
  constructor(
    @Inject(BLUEPRINT_TOKENS.BLUEPRINT_REPO) private readonly repo: IBlueprintRepository,
    @Inject(PROJECTS_TOKENS.PROJECTS_REPO) private readonly projects: IProjectsRepository,
    @Inject(BLUEPRINT_TOKENS.BLUEPRINT_CACHE) private readonly bpCache: IBlueprintCache,
  ) {}

  async getCanvasGraph(institutionId: string, blueprintId: string): Promise<CanvasGraphDto> {
    const meta = await this.repo.getMeta(institutionId, blueprintId);
    if (!meta) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Blueprint not found' });
    }

    return this.bpCache.getOrComputeGraph(institutionId, blueprintId, meta.rev, async () => {
      const [state, project, snapshot, layout, instName] = await Promise.all([
        this.bpCache.getOrRebuildHotState(institutionId, blueprintId),
        this.projects.findById(institutionId, meta.projectId),
        this.projects.findLatestSnapshot(institutionId, meta.projectId),
        this.repo.getLayout(institutionId, blueprintId),
        this.repo.getInstitutionName ? this.repo.getInstitutionName(institutionId) : Promise.resolve(null),
      ]);
      if (!state || !project) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Blueprint not found' });
      }

      const institutionName = instName || 'Institution';
      const snapRes = (snapshot?.resources as ValidationSnapshot | undefined) ?? null;
      const structLevels = (
        snapshot as { hierarchy?: { levels?: Array<{ name: string; enabled?: boolean }> } } | null
      )?.hierarchy?.levels;
      const levelConfigs = buildLevelConfigsFromStructure(structLevels);
      const optionalByLevel = new Map(levelConfigs.map((l) => [l.key, l.optional]));

      const rawNodes = this.buildRawNodes(
        state,
        institutionName,
        snapRes,
        optionalByLevel,
      );

      const childCounts = new Map<string, number>();
      for (const n of rawNodes) {
        if (n.parentId) {
          childCounts.set(n.parentId, (childCounts.get(n.parentId) ?? 0) + 1);
        }
      }
      for (const n of rawNodes) {
        n.childCount = childCounts.get(n.id) ?? 0;
      }

      const edges: CanvasGraphEdgeDto[] = rawNodes
        .filter((n) => n.parentId)
        .map((n) => ({
          id: `e_${n.parentId}_${n.id}`,
          source: n.parentId!,
          target: n.id,
          optional: n.optional,
        }));

      const report = snapRes ? evaluateBlueprint(snapRes, state) : null;
      const blocking = report?.blockingCount ?? 0;
      const warnings = report?.warningCount ?? 0;
      const readinessPercent = report?.readinessPercent ?? 0;

      const palette: CanvasPaletteItemDto[] = levelConfigs.map((cfg) => ({
        ...cfg,
        count: rawNodes.filter((n) => n.level === cfg.key).length,
      }));

      const hasResources = state.sections.length > 0 && state.subjects.length > 0;
      const workflow: CanvasGraphDto['workflow'] = [
        { key: 'academic', label: 'Academic setup', status: 'done' },
        {
          key: 'subjects',
          label: 'Subjects & curriculum',
          status: state.subjects.length > 0 ? 'done' : 'current',
        },
        {
          key: 'resources',
          label: 'Resources',
          status: hasResources && blocking === 0 ? 'done' : state.subjects.length > 0 ? 'current' : 'pending',
        },
        {
          key: 'review',
          label: 'Review & finish',
          status: hasResources && blocking === 0 ? 'current' : 'pending',
        },
      ];

      const positions: Record<string, { x: number; y: number }> = {
        ...state.layoutPositions,
        ...(layout ?? {}),
      };
      const collapsedNodeIds: string[] = [];

      return {
        blueprintId,
        projectId: project._id,
        projectName: project.name,
        projectStatus: project.status,
        rev: meta.rev,
        etag: `"bp-${blueprintId}-rev-${meta.rev}"`,
        workflow,
        levels: palette,
        nodes: rawNodes,
        edges,
        positions,
        collapsedNodeIds,
        readiness: {
          percent: readinessPercent,
          blocking,
          warnings,
          rev: meta.rev,
          stale: false,
        },
      };
    });
  }

  private buildRawNodes(
    state: BlueprintDocumentState,
    institutionName: string,
    snapRes: ValidationSnapshot | null,
    optionalByLevel: Map<HierarchyLevelKey, boolean>,
  ): CanvasGraphNodeDto[] {
    const nodes: CanvasGraphNodeDto[] = [];
    const rootHealth = evaluateNodeHealth(snapRes, state, 'inst', true);
    const secLabel = state.sections.length === 1 ? '1 section' : `${state.sections.length} sections`;
    const subLabel = state.subjects.length === 1 ? '1 subject' : `${state.subjects.length} subjects`;
    nodes.push({
      id: 'inst',
      level: 'institution',
      label: institutionName,
      summary: `${secLabel} · ${subLabel}`,
      status: rootHealth.status,
      progress: rootHealth.progress,
      blockingCount: rootHealth.blockingCount,
      warningCount: rootHealth.warningCount,
      parentId: null,
      childCount: 0,
      optional: false,
    });

    const explicitNodes = state.hierarchyNodes ?? [];
    const seenIds = new Set<string>(['inst']);
    for (const hn of explicitNodes) {
      if (seenIds.has(hn.id)) continue;
      seenIds.add(hn.id);
      const h = evaluateNodeHealth(snapRes, state, hn.id, false);
      nodes.push({
        id: hn.id,
        level: hn.level,
        label: hn.label,
        summary:
          hn.level === 'section'
            ? `${hn.strength ?? 60} students`
            : `${state.scope.academicYear} · ${state.scope.term}`,
        status: h.status,
        progress: h.progress,
        blockingCount: h.blockingCount,
        warningCount: h.warningCount,
        parentId: hn.parentId ?? 'inst',
        childCount: 0,
        optional: optionalByLevel.get(hn.level) ?? true,
        strength: hn.strength,
      });
    }

    // Bridge sections created via Guided mode into the hierarchy if not already explicit
    const unbridgedSections = state.sections.filter((s) => !seenIds.has(s.sectionId));
    if (unbridgedSections.length > 0 && !seenIds.has('sem')) {
      seenIds.add('sem');
      const semHealth = evaluateNodeHealth(snapRes, state, 'sem', false);
      nodes.push({
        id: 'sem',
        level: 'semester',
        label: state.scope.semester,
        summary: `${unbridgedSections.length} sections`,
        status: semHealth.status,
        progress: semHealth.progress,
        blockingCount: semHealth.blockingCount,
        warningCount: semHealth.warningCount,
        parentId: 'inst',
        childCount: unbridgedSections.length,
        optional: optionalByLevel.get('semester') ?? true,
      });
    }

    for (const sec of unbridgedSections) {
      seenIds.add(sec.sectionId);
      const h = evaluateNodeHealth(snapRes, state, sec.sectionId, false);
      nodes.push({
        id: sec.sectionId,
        level: 'section',
        label: sec.name,
        summary: `${sec.strength} students`,
        status: h.status,
        progress: h.progress,
        blockingCount: h.blockingCount,
        warningCount: h.warningCount,
        parentId: 'sem',
        childCount: sec.batches.length,
        optional: false,
        strength: sec.strength,
      });
      for (const batch of sec.batches) {
        if (seenIds.has(batch.batchId)) continue;
        seenIds.add(batch.batchId);
        const bh = evaluateNodeHealth(snapRes, state, batch.batchId, false);
        nodes.push({
          id: batch.batchId,
          level: 'batch',
          label: batch.name,
          summary: `${batch.strength} students`,
          status: bh.status,
          progress: bh.progress,
          blockingCount: bh.blockingCount,
          warningCount: bh.warningCount,
          parentId: sec.sectionId,
          childCount: 0,
          optional: optionalByLevel.get('batch') ?? true,
          strength: batch.strength,
        });
      }
    }

    return nodes;
  }

  async getNodeDetail(
    institutionId: string,
    blueprintId: string,
    nodeId: string,
  ): Promise<{
    node: CanvasGraphNodeDto;
    subjects: BlueprintDocumentState['subjects'];
    issues: RuleIssue[];
    constraints: BlueprintDocumentState['advanced'];
  }> {
    const graph = await this.getCanvasGraph(institutionId, blueprintId);
    const node = graph.nodes.find((n) => n.id === nodeId);
    if (!node) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Node not found' });
    }
    const [state, snapshot] = await Promise.all([
      this.bpCache.getOrRebuildHotState(institutionId, blueprintId),
      this.projects.findLatestSnapshot(institutionId, graph.projectId),
    ]);
    if (!state) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Blueprint not found' });
    }
    const snapRes = (snapshot?.resources as ValidationSnapshot | undefined) ?? null;
    const health = evaluateNodeHealth(snapRes, state, nodeId, nodeId === 'inst');
    return {
      node,
      subjects: state.subjects,
      issues: health.issues,
      constraints: state.advanced,
    };
  }

  async searchNodes(institutionId: string, blueprintId: string, q: string, level?: string) {
    const graph = await this.getCanvasGraph(institutionId, blueprintId);
    const query = q.trim().toLowerCase();
    return {
      items: graph.nodes.filter((n) => {
        if (level && n.level !== level) return false;
        if (query && !n.label.toLowerCase().includes(query)) return false;
        return true;
      }),
    };
  }
}
