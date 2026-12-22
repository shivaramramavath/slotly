import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CanvasHeader } from './components/CanvasHeader';
import { formatProjectStatusLabel, mapSyncStatus } from './components/header/header.types';

describe('header status helpers', () => {
  it('formats project statuses and sync statuses cleanly', () => {
    expect(formatProjectStatusLabel('IN_PROGRESS')).toBe('In progress');
    expect(formatProjectStatusLabel('READY_TO_PUBLISH')).toBe('Ready');

    expect(mapSyncStatus('Saved', 0)).toEqual({ kind: 'saved', label: 'Saved', pendingCount: 0 });
    expect(mapSyncStatus('Saving...', 2)).toEqual({ kind: 'saving', label: 'Saving', pendingCount: 2 });
    expect(mapSyncStatus('Offline, will sync', 3)).toEqual({
      kind: 'offline',
      label: 'Offline',
      pendingCount: 3,
    });
    expect(mapSyncStatus('Conflict, resolving', 1)).toEqual({
      kind: 'failed',
      label: 'Sync failed',
      pendingCount: 1,
    });
  });
});

describe('CanvasHeader component', () => {
  const workflow = [
    { key: 'academic', label: 'Academic setup', status: 'done' as const },
    { key: 'curriculum', label: 'Curriculum', status: 'current' as const },
    { key: 'resources', label: 'Resources', status: 'pending' as const },
    { key: 'review', label: 'Review', status: 'pending' as const, lockedReason: 'Complete Resources first' },
  ];

  it('renders 56px 3-zone header with quiet status badge, step lines, sync status, and blocking count', () => {
    const html = renderToStaticMarkup(
      <CanvasHeader
        projectId="proj_1"
        projectName="IT Semester 4 — Spring 2027"
        projectStatus="IN_PROGRESS"
        workflow={workflow}
        syncStatus="Offline, will sync"
        pendingCount={3}
        blockingCount={4}
        onToggleAi={vi.fn()}
        onSaveTemplate={vi.fn()}
        onValidate={vi.fn()}
      />,
    );

    expect(html).toContain('h-14');
    expect(html).toContain('In progress');
    expect(html).toContain('IT Semester 4 — Spring 2027');
    expect(html).toContain('Step 2 of 4:');
    expect(html).toContain('Offline (3)');
    expect(html).toContain('Slotly AI');
    expect(html).toContain('More actions');
    expect(html).toContain('Validate Blueprint');
    expect(html).toContain('>4<');
  });

  it('renders Sync failed with Retry and Validating spinner state', () => {
    const html = renderToStaticMarkup(
      <CanvasHeader
        projectId="proj_1"
        projectName="Spring 2027"
        projectStatus="DRAFT"
        workflow={workflow}
        syncStatus="Conflict, resolving"
        validating={true}
        onRetrySync={vi.fn()}
        onSaveTemplate={vi.fn()}
        onValidate={vi.fn()}
      />,
    );

    expect(html).toContain('Sync failed');
    expect(html).toContain('Retry');
    expect(html).toContain('Validating...');
  });
});
