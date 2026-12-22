'use client';

import * as React from 'react';
import {
  isEditableEventTarget,
  matchCanvasShortcut,
  type CanvasShortcutActionId,
} from '../model/keyboard-shortcuts';

export interface UseCanvasKeyboardShortcutsOptions {
  enabled: boolean;
  locked: boolean;
  onAction: (action: CanvasShortcutActionId, event: KeyboardEvent) => void;
  onSpacePanChange?: (panning: boolean) => void;
}

export function useCanvasKeyboardShortcuts({
  enabled,
  locked,
  onAction,
  onSpacePanChange,
}: UseCanvasKeyboardShortcutsOptions): void {
  const onActionRef = React.useRef(onAction);
  const onSpacePanRef = React.useRef(onSpacePanChange);
  onActionRef.current = onAction;
  onSpacePanRef.current = onSpacePanChange;

  React.useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !isEditableEventTarget(e.target)) {
        e.preventDefault();
        onSpacePanRef.current?.(true);
        return;
      }

      const action = matchCanvasShortcut(e);
      if (!action) return;

      // Always allow Escape (e.g. closing active dialogs/rename) even if inside an overlay
      if (action !== 'escape' && isEditableEventTarget(e.target)) {
        return;
      }

      if (
        locked &&
        (action === 'delete' ||
          action === 'duplicate' ||
          action === 'paste' ||
          action === 'cut' ||
          action === 'rename' ||
          action === 'undo' ||
          action === 'redo' ||
          action === 'nudgeLeft' ||
          action === 'nudgeRight' ||
          action === 'nudgeUp' ||
          action === 'nudgeDown')
      ) {
        return;
      }

      if (
        action === 'selectAll' ||
        action === 'copy' ||
        action === 'paste' ||
        action === 'cut' ||
        action === 'duplicate' ||
        action === 'undo' ||
        action === 'redo' ||
        action === 'delete' ||
        action === 'search' ||
        action === 'shortcutsHelp' ||
        action.startsWith('nudge')
      ) {
        e.preventDefault();
      }

      onActionRef.current(action, e);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        onSpacePanRef.current?.(false);
      }
    };

    const handleBlur = () => {
      onSpacePanRef.current?.(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [enabled, locked]);
}
