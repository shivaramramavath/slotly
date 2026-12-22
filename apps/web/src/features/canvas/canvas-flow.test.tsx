import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_LEVEL_CONFIGS } from '@slotly/ops';
import { CanvasErrorBoundary } from '@/shared/data-states/CanvasErrorBoundary';
import type { CanvasGraphNode, CanvasPaletteItem } from './api/canvas.api';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import {
  buildNodeBreadcrumb,
  computeLevelBands,
  pluralize,
} from './model/formatters';

describe('hierarchy flow formatters and bands', () => {
  it('pluralizes counts correctly', () => {
    expect(pluralize(0, 'section')).toBe('0 sections');
    expect(pluralize(1, 'section')).toBe('1 section');
    expect(pluralize(2, 'section')).toBe('2 sections');
  });

  it('computes level bands and node breadcrumbs from structure', () => {
    const nodes: CanvasGraphNode[] = [
      {
        id: 'inst',
        level: 'institution',
        parentId: null,
        label: 'Aditya Institute',
        summary: '1 semester',
        status: 'complete',
        progress: 100,
        blockingCount: 0,
        warningCount: 0,
        childCount: 1,
        optional: false,
      },
      {
        id: 'yr_1',
        level: 'year',
        parentId: 'inst',
        label: 'Year 1',
        summary: '1 section',
        status: 'complete',
        progress: 100,
        blockingCount: 0,
        warningCount: 0,
        childCount: 0,
        optional: true,
      },
    ];
    const levels: CanvasPaletteItem[] = DEFAULT_LEVEL_CONFIGS.map((l) => ({
      ...l,
      count: l.key === 'institution' ? 1 : l.key === 'year' ? 1 : 0,
    }));
    const bands = computeLevelBands(
      nodes,
      { inst: { x: 80, y: 40 }, yr_1: { x: 80, y: 196 } },
      levels,
    );
    expect(bands.map((b) => b.label)).toEqual(['Institution', 'Year of study']);

    const crumb = buildNodeBreadcrumb('yr_1', nodes);
    expect(crumb.map((c) => c.label)).toEqual(['Aditya Institute', 'Year 1']);
  });
});

describe('CanvasErrorBoundary and AiAssistantDrawer', () => {
  it('renders children inside CanvasErrorBoundary', () => {
    const html = renderToStaticMarkup(
      <CanvasErrorBoundary areaName="Canvas">
        <div>Canvas OK</div>
      </CanvasErrorBoundary>,
    );
    expect(html).toContain('Canvas OK');
  });

  it('renders AiAssistantDrawer docked below header with suggestions, attachment table, and proposal checkboxes', () => {
    const html = renderToStaticMarkup(
      <AiAssistantDrawer
        open={true}
        projectId="proj_1"
        aiAvailable={true}
        aiInput=""
        aiBusy={false}
        aiError={null}
        proposal={{
          proposalId: 'prop_1',
          summary: 'Add 1 section',
          checks: ['All checks passed'],
          ops: [
            {
              opId: 'op_1',
              schemaVersion: 1,
              actorId: 'u_1',
              ts: '2026-12-22T00:00:00Z',
              type: 'addSection',
              sectionId: 'sec_1',
              name: 'Sec A',
              strength: 60,
            },
          ],
        }}
        messages={[{ id: 'm1', role: 'user', text: 'hi' }]}
        suggestions={['Assign qualified faculty to 2 unassigned subjects']}
        attachment={{
          filename: 'subjects.csv',
          detectedKind: 'subjects',
          headers: ['code', 'name'],
          rows: [{ code: 'CS101', name: 'Algorithms' }],
          warnings: [],
          totalRows: 1,
        }}
        budgetPercent={42}
        onClose={vi.fn()}
        onAiInputChange={vi.fn()}
        onAiPrompt={vi.fn()}
        onAiAccept={vi.fn()}
        onAiReject={vi.fn()}
      />,
    );

    expect(html).toContain('top-[53px]');
    expect(html).toContain('42%');
    expect(html).toContain('Assign qualified faculty to 2 unassigned subjects');
    expect(html).toContain('subjects.csv');
    expect(html).toContain('Proposed Changes');
    expect(html).toContain('Apply Changes');
    expect(html).toContain('Discard');
  });
});
