import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Skeleton } from '@/shared/ui/skeleton';
import {
  CanvasSkeleton,
  ChartSkeleton,
  DetailHeaderSkeleton,
  FormSkeleton,
  StatCardSkeleton,
  TableSkeleton,
  WizardSkeleton,
} from '@/shared/ui/skeletons';
import { DataBoundary } from './DataBoundary';
import { LoadingState } from './LoadingState';

describe('Skeletons & DataBoundary states', () => {
  it('renders Skeleton with reduced-motion support and aria-hidden', () => {
    const html = renderToStaticMarkup(<Skeleton className="h-4 w-24" />);
    expect(html).toContain('motion-reduce:animate-none');
    expect(html).toContain('aria-hidden="true"');
  });

  it('renders all composable shape-matched skeletons', () => {
    const html = renderToStaticMarkup(
      <>
        <StatCardSkeleton />
        <TableSkeleton rows={3} columns={4} />
        <ChartSkeleton />
        <FormSkeleton fields={2} />
        <DetailHeaderSkeleton />
        <WizardSkeleton />
        <CanvasSkeleton />
      </>,
    );
    expect(html).toContain('skeleton-shimmer');
    expect(html).toContain('aria-hidden="true"');
  });

  it('renders LoadingState with accessible busy region and live announcement', () => {
    const html = renderToStaticMarkup(<LoadingState message="Loading faculty list..." />);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Loading faculty list...');
  });

  it('renders DataBoundary error, empty, updating, and success states', () => {
    const err = Object.assign(new Error('Backend down'), { requestId: 'req_500' });
    const errHtml = renderToStaticMarkup(
      <DataBoundary isLoading={false} error={err} data={null} onRetry={() => undefined}>
        {() => <div>ok</div>}
      </DataBoundary>,
    );
    expect(errHtml).toContain('Backend down');
    expect(errHtml).toContain('Request ID: req_500');
    expect(errHtml).toContain('Retry');

    const emptyHtml = renderToStaticMarkup(
      <DataBoundary
        isLoading={false}
        error={null}
        data={[]}
        isEmpty={(d) => d.length === 0}
        emptyFallback={<div>Empty state</div>}
      >
        {() => <div>ok</div>}
      </DataBoundary>,
    );
    expect(emptyHtml).toContain('Empty state');

    const updatingHtml = renderToStaticMarkup(
      <DataBoundary isLoading={false} isFetching data={['row1']} error={null}>
        {(rows) => <div>{rows[0]}</div>}
      </DataBoundary>,
    );
    expect(updatingHtml).toContain('row1');
    expect(updatingHtml).toContain('Updating...');
    expect(updatingHtml).toContain('aria-busy="true"');
  });
});
