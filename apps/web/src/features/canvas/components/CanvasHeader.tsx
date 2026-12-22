'use client';

import * as React from 'react';
import { BookmarkPlus, Copy, Pencil } from 'lucide-react';
import type { SyncStatus } from '@/stores/blueprint-store';
import { HeaderActions } from './header/HeaderActions';
import { HeaderBreadcrumb } from './header/HeaderBreadcrumb';
import { HeaderStepIndicator } from './header/HeaderStepIndicator';
import { HeaderSyncStatus } from './header/HeaderSyncStatus';
import type { HeaderMoreAction, WorkflowStepItem } from './header/header.types';

export type { WorkflowStepItem };

export function CanvasHeader({
  projectId: _projectId,
  projectName,
  projectStatus,
  workflow,
  syncStatus,
  pendingCount = 0,
  blockingCount = 0,
  validating = false,
  aiOpen,
  onToggleAi,
  onSelectStep,
  onRenameProject,
  onDuplicateProject,
  onRetrySync,
  onSaveTemplate,
  onValidate,
}: {
  projectId: string;
  projectName: string;
  projectStatus: string;
  workflow: WorkflowStepItem[];
  syncStatus: SyncStatus;
  pendingCount?: number;
  blockingCount?: number;
  validating?: boolean;
  aiOpen?: boolean;
  onToggleAi?: () => void;
  onSelectStep?: (stepKey: string) => void;
  onRenameProject?: (nextName: string) => void;
  onDuplicateProject?: () => void;
  onRetrySync?: () => void;
  onSaveTemplate: () => void;
  onValidate: () => void;
}) {
  const [editingName, setEditingName] = React.useState(false);

  const moreActions = React.useMemo<HeaderMoreAction[]>(() => {
    const list: HeaderMoreAction[] = [
      {
        id: 'save-template',
        label: 'Save as template',
        icon: <BookmarkPlus className="h-3.5 w-3.5 text-zinc-400" />,
        onSelect: onSaveTemplate,
      },
    ];
    if (onRenameProject) {
      list.push({
        id: 'rename',
        label: 'Rename project',
        icon: <Pencil className="h-3.5 w-3.5 text-zinc-400" />,
        onSelect: () => setEditingName(true),
      });
    }
    if (onDuplicateProject) {
      list.push({
        id: 'duplicate',
        label: 'Duplicate project',
        icon: <Copy className="h-3.5 w-3.5 text-zinc-400" />,
        onSelect: onDuplicateProject,
      });
    }
    return list;
  }, [onSaveTemplate, onRenameProject, onDuplicateProject]);

  return (
    <header className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-white/10 bg-[#09090b] px-4">
      {/* Left Zone */}
      <div className="min-w-0 justify-self-start">
        <HeaderBreadcrumb
          projectName={projectName}
          projectStatus={projectStatus}
          editing={editingName}
          onStartEdit={() => setEditingName(true)}
          onCancelEdit={() => setEditingName(false)}
          onRenameProject={onRenameProject}
        />
      </div>

      {/* Centre Zone */}
      <div className="justify-self-center">
        <HeaderStepIndicator workflow={workflow} onSelectStep={onSelectStep} />
      </div>

      {/* Right Zone */}
      <div className="flex items-center gap-3 justify-self-end">
        <HeaderSyncStatus
          syncStatus={syncStatus}
          pendingCount={pendingCount}
          onRetrySync={onRetrySync}
        />
        <HeaderActions
          aiOpen={aiOpen}
          validating={validating}
          blockingCount={blockingCount}
          moreActions={moreActions}
          onToggleAi={onToggleAi}
          onValidate={onValidate}
        />
      </div>
    </header>
  );
}
