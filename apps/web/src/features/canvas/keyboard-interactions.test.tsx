import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasGraphNode } from './api/canvas.api';
import { CanvasContextMenu } from './components/CanvasContextMenu';
import { DeleteConfirmDialog } from './components/DeleteConfirmDialog';
import { MultiSelectToolbar } from './components/MultiSelectToolbar';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { buildPasteOps, copyNodesToClipboard } from './model/canvas-clipboard';
import {
  formatShortcutKeys,
  isEditableEventTarget,
  matchCanvasShortcut,
  CANVAS_SHORTCUTS,
} from './model/keyboard-shortcuts';
import { LayoutHistoryManager } from './model/layout-history';

const sampleNodes: CanvasGraphNode[] = [
  {
    id: 'inst',
    level: 'institution',
    parentId: null,
    label: 'Aditya Institute',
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
    summary: '60 students',
    status: 'complete',
    progress: 100,
    blockingCount: 0,
    warningCount: 0,
    childCount: 0,
    optional: false,
    strength: 60,
  },
];

describe('Canvas keyboard shortcuts & interaction system', () => {
  it('matches all node, clipboard, history, selection, and navigation shortcuts', () => {
    const base = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
    expect(matchCanvasShortcut({ ...base, key: 'Delete' })).toBe('delete');
    expect(matchCanvasShortcut({ ...base, key: 'Backspace' })).toBe('delete');
    expect(matchCanvasShortcut({ ...base, key: 'a', ctrlKey: true })).toBe('selectAll');
    expect(matchCanvasShortcut({ ...base, key: 'Escape' })).toBe('escape');
    expect(matchCanvasShortcut({ ...base, key: 'd', ctrlKey: true })).toBe('duplicate');
    expect(matchCanvasShortcut({ ...base, key: 'c', ctrlKey: true })).toBe('copy');
    expect(matchCanvasShortcut({ ...base, key: 'v', ctrlKey: true })).toBe('paste');
    expect(matchCanvasShortcut({ ...base, key: 'x', ctrlKey: true })).toBe('cut');
    expect(matchCanvasShortcut({ ...base, key: 'Enter' })).toBe('openConfig');
    expect(matchCanvasShortcut({ ...base, key: 'F2' })).toBe('rename');
    expect(matchCanvasShortcut({ ...base, key: 'z', ctrlKey: true })).toBe('undo');
    expect(matchCanvasShortcut({ ...base, key: 'z', ctrlKey: true, shiftKey: true })).toBe('redo');
    expect(matchCanvasShortcut({ ...base, key: 'y', ctrlKey: true })).toBe('redo');
    expect(matchCanvasShortcut({ ...base, key: '+' })).toBe('zoomIn');
    expect(matchCanvasShortcut({ ...base, key: '-' })).toBe('zoomOut');
    expect(matchCanvasShortcut({ ...base, key: '0' })).toBe('fitView');
    expect(matchCanvasShortcut({ ...base, key: '1' })).toBe('zoom100');
    expect(matchCanvasShortcut({ ...base, key: '!', shiftKey: true })).toBe('fitSelected');
    expect(matchCanvasShortcut({ ...base, key: 'F', shiftKey: true })).toBe('fitView');
    expect(matchCanvasShortcut({ ...base, key: '?' })).toBe('shortcutsHelp');
  });

  it('prevents canvas shortcuts when focus is inside editable inputs or dialogs', () => {
    expect(isEditableEventTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(
      isEditableEventTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
    ).toBe(true);
    expect(isEditableEventTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false);

    const copyDef = CANVAS_SHORTCUTS.find((s) => s.id === 'copy')!;
    expect(formatShortcutKeys(copyDef, false)).toBe('Ctrl+C');
    expect(formatShortcutKeys(copyDef, true)).toBe('⌘C');
  });

  it('copies and pastes selected nodes with unique IDs, offset positions, and valid parents', () => {
    const positions = {
      inst: { x: 100, y: 40 },
      sem_1: { x: 100, y: 180 },
      sec_1: { x: 100, y: 320 },
    };
    const copied = copyNodesToClipboard(['inst', 'sem_1', 'sec_1'], sampleNodes, positions);
    expect(copied).not.toBeNull();
    // Root inst must never be copied
    expect(copied!.nodes.map((n) => n.originalId)).toEqual(['sem_1', 'sec_1']);

    const plan = buildPasteOps(copied!, sampleNodes, positions);
    expect(plan.createdIds).toHaveLength(2);
    expect(plan.ops[0]).toMatchObject({ type: 'addHierarchyNode', level: 'semester', parentId: 'inst' });
    expect(plan.ops[1]).toMatchObject({
      type: 'addHierarchyNode',
      level: 'section',
      parentId: plan.createdIds[0],
    });
    expect(plan.newPositions[plan.createdIds[0]!]!.x).toBeGreaterThan(100);
  });

  it('tracks node movement undo and redo in LayoutHistoryManager', () => {
    const history = new LayoutHistoryManager();
    expect(history.canUndo()).toBe(false);
    history.recordMove({ sec_1: { x: 100, y: 320 } }, { sec_1: { x: 180, y: 320 } });
    expect(history.canUndo()).toBe(true);
    expect(history.undo()).toEqual({ sec_1: { x: 100, y: 320 } });
    expect(history.canRedo()).toBe(true);
    expect(history.redo()).toEqual({ sec_1: { x: 180, y: 320 } });
  });

  it('renders DeleteConfirmDialog, MultiSelectToolbar, CanvasContextMenu, and ShortcutsDialog', () => {
    const deleteHtml = renderToStaticMarkup(
      <DeleteConfirmDialog
        open={true}
        targetLabels={['Sem 1']}
        dependentChildCount={2}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(deleteHtml).toContain('Delete Sem 1?');
    expect(deleteHtml).toContain('2 dependent child nodes');

    const multiHtml = renderToStaticMarkup(
      <MultiSelectToolbar
        selectedCount={3}
        locked={false}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        onAlignHorizontal={vi.fn()}
        onAlignVertical={vi.fn()}
        onFitSelected={vi.fn()}
      />,
    );
    expect(multiHtml).toContain('3 selected');

    const menuHtml = renderToStaticMarkup(
      <CanvasContextMenu
        target={{ kind: 'node', nodeId: 'sem_1', x: 100, y: 100, isRoot: false, label: 'Sem 1' }}
        locked={false}
        canPaste={true}
        onClose={vi.fn()}
        onConfigureNode={vi.fn()}
        onRenameNode={vi.fn()}
        onDuplicateNode={vi.fn()}
        onCopyNode={vi.fn()}
        onDeleteNode={vi.fn()}
        onSelectConnected={vi.fn()}
        onFitNode={vi.fn()}
        onAddChildNode={vi.fn()}
        onInspectEdge={vi.fn()}
        onDeleteEdge={vi.fn()}
        onPaste={vi.fn()}
        onSelectAll={vi.fn()}
        onFitView={vi.fn()}
        onResetZoom={vi.fn()}
        onAddSection={vi.fn()}
      />,
    );
    expect(menuHtml).toContain('Configure node');
    expect(menuHtml).toContain('Rename');
    expect(menuHtml).toContain('Duplicate');

    const shortcutsHtml = renderToStaticMarkup(
      <ShortcutsDialog open={true} onClose={vi.fn()} />,
    );
    expect(shortcutsHtml).toContain('Keyboard shortcuts');
    expect(shortcutsHtml).toContain('Select all nodes');
    expect(shortcutsHtml).toContain('Duplicate selected nodes');
  });
});
