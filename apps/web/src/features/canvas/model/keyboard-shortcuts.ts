export type ShortcutCategory =
  | 'Selection'
  | 'Editing'
  | 'Clipboard'
  | 'Navigation'
  | 'History'
  | 'Node operations';

export type CanvasShortcutActionId =
  | 'delete'
  | 'selectAll'
  | 'escape'
  | 'duplicate'
  | 'copy'
  | 'paste'
  | 'cut'
  | 'openConfig'
  | 'rename'
  | 'undo'
  | 'redo'
  | 'zoomIn'
  | 'zoomOut'
  | 'fitView'
  | 'zoom100'
  | 'fitSelected'
  | 'shortcutsHelp'
  | 'search'
  | 'nudgeLeft'
  | 'nudgeRight'
  | 'nudgeUp'
  | 'nudgeDown';

export interface ShortcutDefinition {
  id: CanvasShortcutActionId;
  category: ShortcutCategory;
  label: string;
  keys: string;
  macKeys?: string;
  requiresUnlocked?: boolean;
}

export const CANVAS_SHORTCUTS: readonly ShortcutDefinition[] = [
  // Selection
  { id: 'selectAll', category: 'Selection', label: 'Select all nodes', keys: 'Ctrl+A', macKeys: '⌘A' },
  { id: 'escape', category: 'Selection', label: 'Clear selection / close dialog', keys: 'Esc' },

  // Node operations
  { id: 'openConfig', category: 'Node operations', label: 'Open node configuration', keys: 'Enter' },
  { id: 'rename', category: 'Node operations', label: 'Rename selected node', keys: 'F2', requiresUnlocked: true },
  { id: 'delete', category: 'Node operations', label: 'Delete selected nodes / edges', keys: 'Del / Backspace', requiresUnlocked: true },

  // Clipboard
  { id: 'copy', category: 'Clipboard', label: 'Copy selected nodes', keys: 'Ctrl+C', macKeys: '⌘C' },
  { id: 'cut', category: 'Clipboard', label: 'Cut selected nodes', keys: 'Ctrl+X', macKeys: '⌘X', requiresUnlocked: true },
  { id: 'paste', category: 'Clipboard', label: 'Paste copied nodes', keys: 'Ctrl+V', macKeys: '⌘V', requiresUnlocked: true },
  { id: 'duplicate', category: 'Clipboard', label: 'Duplicate selected nodes', keys: 'Ctrl+D', macKeys: '⌘D', requiresUnlocked: true },

  // History
  { id: 'undo', category: 'History', label: 'Undo', keys: 'Ctrl+Z', macKeys: '⌘Z', requiresUnlocked: true },
  { id: 'redo', category: 'History', label: 'Redo', keys: 'Ctrl+Y / Ctrl+Shift+Z', macKeys: '⌘⇧Z', requiresUnlocked: true },

  // Navigation
  { id: 'zoomIn', category: 'Navigation', label: 'Zoom in', keys: '+' },
  { id: 'zoomOut', category: 'Navigation', label: 'Zoom out', keys: '-' },
  { id: 'fitView', category: 'Navigation', label: 'Fit view', keys: '0 / Shift+F' },
  { id: 'zoom100', category: 'Navigation', label: 'Zoom to 100%', keys: '1' },
  { id: 'fitSelected', category: 'Navigation', label: 'Fit selected nodes', keys: 'Shift+1' },
  { id: 'search', category: 'Navigation', label: 'Search nodes', keys: '/' },
  { id: 'shortcutsHelp', category: 'Navigation', label: 'Keyboard shortcuts help', keys: '?' },

  // Editing
  { id: 'nudgeLeft', category: 'Editing', label: 'Nudge selected node', keys: 'Arrow keys (Shift: 40px)', requiresUnlocked: true },
];

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent || '');
}

export function formatShortcutKeys(def: ShortcutDefinition, mac = isMacPlatform()): string {
  return mac && def.macKeys ? def.macKeys : def.keys;
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = el.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (el.isContentEditable) return true;
  const role = el.getAttribute?.('role');
  if (role === 'textbox' || role === 'combobox') return true;
  if (el.closest?.('[contenteditable="true"], [role="dialog"], [role="menu"]')) return true;
  return false;
}

export function matchCanvasShortcut(e: {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): CanvasShortcutActionId | null {
  if (e.altKey) return null;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();

  if (e.key === 'Escape') return 'escape';

  if (mod) {
    if (k === 'a' && !e.shiftKey) return 'selectAll';
    if (k === 'c' && !e.shiftKey) return 'copy';
    if (k === 'v' && !e.shiftKey) return 'paste';
    if (k === 'x' && !e.shiftKey) return 'cut';
    if (k === 'd' && !e.shiftKey) return 'duplicate';
    if (k === 'z' && !e.shiftKey) return 'undo';
    if ((k === 'z' && e.shiftKey) || (k === 'y' && !e.shiftKey)) return 'redo';
    return null;
  }

  if (e.key === 'Delete' || e.key === 'Backspace') return 'delete';
  if (e.key === 'Enter') return 'openConfig';
  if (e.key === 'F2') return 'rename';
  if (e.key === '?' || (e.key === '/' && e.shiftKey)) return 'shortcutsHelp';
  if (e.key === '/' && !e.shiftKey) return 'search';
  if (e.key === '+' || e.key === '=') return 'zoomIn';
  if (e.key === '-' || e.key === '_') return 'zoomOut';
  if (e.key === '0' || (k === 'f' && e.shiftKey)) return 'fitView';
  if ((e.key === '1' && e.shiftKey) || e.key === '!' || (e.code === 'Digit1' && e.shiftKey)) {
    return 'fitSelected';
  }
  if (e.key === '1' && !e.shiftKey) return 'zoom100';
  if (e.key === 'ArrowLeft') return 'nudgeLeft';
  if (e.key === 'ArrowRight') return 'nudgeRight';
  if (e.key === 'ArrowUp') return 'nudgeUp';
  if (e.key === 'ArrowDown') return 'nudgeDown';

  return null;
}
