import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Position, ReactFlowProvider } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVEL_CONFIGS } from '@slotly/ops';
import type { CanvasGraphEdge, CanvasGraphNode } from './api/canvas.api';
import { HierarchyEdge, type HierarchyEdgeData } from './components/HierarchyEdge';
import {
  buildEdgePath,
  computeSelectedPathEdgeIds,
  computeSkippedLevels,
} from './model/edge-path';

describe('edge path builder', () => {
  it('draws a smooth curved bezier by default', () => {
    const res = buildEdgePath({ sourceX: 200, sourceY: 100, targetX: 320, targetY: 240 });
    expect(res.path).toContain(' C ');
    expect(res.isFallbackCurve).toBe(false);
  });

  it('draws a straight vertical line when parent and child are aligned in rounded-tree mode', () => {
    const res = buildEdgePath({
      sourceX: 200,
      sourceY: 100,
      targetX: 200,
      targetY: 240,
      mode: 'rounded-tree',
    });
    expect(res.path).toBe('M 200 100 L 200 240');
    expect(res.isFallbackCurve).toBe(false);
  });

  it('draws a rounded orthogonal tree connector with shared sibling busY', () => {
    const res = buildEdgePath({
      sourceX: 200,
      sourceY: 100,
      targetX: 400,
      targetY: 260,
      busY: 180,
      radius: 14,
      mode: 'rounded-tree',
    });
    expect(res.path).toContain('Q 200 180 214 180');
    expect(res.path).toContain('Q 400 180 400 194');
    expect(res.labelY).toBe(180);
    expect(res.isFallbackCurve).toBe(false);
  });

  it('clamps radius safely for tight spacing and wide spacing', () => {
    const tight = buildEdgePath({
      sourceX: 100,
      sourceY: 100,
      targetX: 112,
      targetY: 130,
      radius: 14,
      mode: 'rounded-tree',
    });
    expect(tight.path).toContain('Q ');
    expect(tight.isFallbackCurve).toBe(false);
  });

  it('falls back to a smooth cubic bezier when target is above or level with source', () => {
    const res = buildEdgePath({
      sourceX: 100,
      sourceY: 200,
      targetX: 300,
      targetY: 190,
      mode: 'rounded-tree',
    });
    expect(res.path).toContain(' C ');
    expect(res.isFallbackCurve).toBe(true);
  });

  it('supports straight and curved modes explicitly', () => {
    const straight = buildEdgePath({
      sourceX: 100,
      sourceY: 100,
      targetX: 250,
      targetY: 240,
      mode: 'straight',
    });
    expect(straight.path).toBe('M 100 100 L 250 240');

    const curved = buildEdgePath({
      sourceX: 100,
      sourceY: 100,
      targetX: 250,
      targetY: 240,
      mode: 'curved',
    });
    expect(curved.path).toContain(' C ');
    expect(curved.isFallbackCurve).toBe(false);
  });
});

describe('skipped levels and selected path computation', () => {
  it('detects skipped optional levels between institution and semester', () => {
    const skipped = computeSkippedLevels('institution', 'semester', DEFAULT_LEVEL_CONFIGS);
    expect(skipped.map((s) => s.key)).toEqual(['department', 'program', 'year']);
  });

  it('highlights ancestor edges up to root and direct child edges', () => {
    const nodes: CanvasGraphNode[] = [
      {
        id: 'inst',
        level: 'institution',
        parentId: null,
        label: 'Inst',
        summary: '',
        status: 'complete',
        progress: 100,
        blockingCount: 0,
        warningCount: 0,
        childCount: 1,
        optional: false,
      },
      {
        id: 'sem_1',
        level: 'semester',
        parentId: 'inst',
        label: 'Sem 1',
        summary: '',
        status: 'complete',
        progress: 100,
        blockingCount: 0,
        warningCount: 0,
        childCount: 1,
        optional: true,
      },
      {
        id: 'sec_1',
        level: 'section',
        parentId: 'sem_1',
        label: 'CSE-A',
        summary: '',
        status: 'complete',
        progress: 100,
        blockingCount: 0,
        warningCount: 0,
        childCount: 0,
        optional: false,
      },
      {
        id: 'sec_2',
        level: 'section',
        parentId: 'inst',
        label: 'Other',
        summary: '',
        status: 'complete',
        progress: 100,
        blockingCount: 0,
        warningCount: 0,
        childCount: 0,
        optional: false,
      },
    ];
    const edges: CanvasGraphEdge[] = [
      { id: 'e1', source: 'inst', target: 'sem_1', optional: true },
      { id: 'e2', source: 'sem_1', target: 'sec_1', optional: false },
      { id: 'e3', source: 'inst', target: 'sec_2', optional: false },
    ];

    const highlighted = computeSelectedPathEdgeIds(edges, nodes, 'sem_1');
    expect(highlighted.has('e1')).toBe(true);
    expect(highlighted.has('e2')).toBe(true);
    expect(highlighted.has('e3')).toBe(false);
  });
});

describe('HierarchyEdge variants', () => {
  function renderEdge(data: HierarchyEdgeData) {
    return renderToStaticMarkup(
      <ReactFlowProvider>
        <svg>
          <HierarchyEdge
            id="edge-1"
            source="inst"
            target="sem_1"
            sourceX={100}
            sourceY={80}
            targetX={240}
            targetY={220}
            sourcePosition={Position.Bottom}
            targetPosition={Position.Top}
            data={data as unknown as Record<string, unknown>}
          />
        </svg>
      </ReactFlowProvider>,
    );
  }

  it('renders required, optional, skipped, ghost, selected, and read-only variants', () => {
    const reqHtml = renderEdge({ optional: false, childStatus: 'complete' });
    expect(reqHtml).toContain('data-edge-variant="required"');
    expect(reqHtml).toContain('var(--edge-status-complete)');

    const optHtml = renderEdge({ optional: true, childStatus: 'attention' });
    expect(optHtml).toContain('data-edge-variant="optional"');
    expect(optHtml).toContain('var(--edge-dash-optional)');
    expect(optHtml).toContain('var(--edge-status-attention)');

    const skippedHtml = renderEdge({
      skippedLevels: [{ key: 'department', label: 'Department' }],
      childStatus: 'blocked',
    });
    expect(skippedHtml).toContain('data-edge-variant="skipped"');
    expect(skippedHtml).toContain('var(--edge-dash-skipped)');
    expect(skippedHtml).toContain('skips Department');

    const ghostHtml = renderEdge({ isGhost: true });
    expect(ghostHtml).toContain('data-edge-variant="ghost"');
    expect(ghostHtml).toContain('slotly-edge-animated');

    const selectedHtml = renderEdge({ isSelectedPath: true });
    expect(selectedHtml).toContain('data-edge-selected="true"');

    const roHtml = renderEdge({ readOnly: true, skippedLevels: [{ key: 'department', label: 'Department' }] });
    expect(roHtml).not.toContain('role="button"');
    expect(roHtml).not.toContain('skips Department');
  });
});
