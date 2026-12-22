import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BlueprintEdgesSkeleton,
  BlueprintNodeSkeleton,
  CanvasGraphSkeleton,
  CanvasSkeleton,
  HeaderSkeleton,
  InspectorSkeleton,
  NodeExplorerSkeleton,
  ResourceCardSkeleton,
  SidebarSkeleton,
  WorkspaceSkeleton,
} from './skeletons';

describe('Workspace skeleton loading components', () => {
  it('renders WorkspaceSkeleton with header, left sidebar, realistic graph, and right inspector', () => {
    const html = renderToStaticMarkup(
      <WorkspaceSkeleton statusMessage="Resolving inherited resources..." />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Resolving inherited resources...');
    expect(html).toContain('<svg');
    expect(html).toContain('skeleton-shimmer');
  });

  it('renders individual modular skeleton subcomponents cleanly', () => {
    expect(renderToStaticMarkup(<HeaderSkeleton />)).toContain('<header');
    expect(renderToStaticMarkup(<SidebarSkeleton />)).toContain('<aside');
    expect(renderToStaticMarkup(<NodeExplorerSkeleton />)).toContain('skeleton-shimmer');
    expect(renderToStaticMarkup(<BlueprintNodeSkeleton dashed />)).toContain('border-dashed');
    expect(renderToStaticMarkup(<BlueprintEdgesSkeleton />)).toContain('<path');
    expect(renderToStaticMarkup(<CanvasGraphSkeleton />)).toContain('Preparing blueprint canvas...');
    expect(renderToStaticMarkup(<InspectorSkeleton />)).toContain('<aside');
    expect(renderToStaticMarkup(<ResourceCardSkeleton />)).toContain('skeleton-shimmer');
    expect(renderToStaticMarkup(<CanvasSkeleton statusMessage="Loading..." />)).toContain(
      'Loading...',
    );
  });
});
