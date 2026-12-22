'use client';

import * as React from 'react';
import Link from 'next/link';
import { routes } from '@/config/routes';
import { formatProjectStatusLabel } from './header.types';

export function HeaderBreadcrumb({
  projectName,
  projectStatus,
  editing,
  onStartEdit,
  onCancelEdit,
  onRenameProject,
}: {
  projectName: string;
  projectStatus: string;
  editing: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onRenameProject?: (nextName: string) => void;
}) {
  const [draft, setDraft] = React.useState(projectName);

  React.useEffect(() => {
    setDraft(projectName);
  }, [projectName]);

  const commit = () => {
    const trimmed = draft.trim();
    onCancelEdit();
    if (trimmed && trimmed !== projectName) {
      onRenameProject?.(trimmed);
    } else {
      setDraft(projectName);
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Link
        href={routes.dashboard()}
        className="shrink-0 text-base font-bold tracking-tight text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded"
      >
        slot<span className="text-yellow-400">ly</span>
      </Link>

      <div className="hidden min-[900px]:flex items-center gap-2 text-xs text-zinc-500">
        <span>/</span>
        <Link
          href={routes.projects()}
          className="text-zinc-400 hover:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded"
        >
          Projects
        </Link>
      </div>

      <span className="text-zinc-600 text-xs">/</span>

      {editing ? (
        <input
          autoFocus
          aria-label="Project name"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') {
              setDraft(projectName);
              onCancelEdit();
            }
          }}
          className="h-7 w-40 rounded border border-white/30 bg-zinc-950 px-2 text-xs font-medium text-zinc-100 focus:outline-none"
        />
      ) : (
        <button
          type="button"
          title={`${projectName} (click to rename)`}
          onClick={onStartEdit}
          className="max-w-[140px] sm:max-w-[200px] truncate rounded px-1 py-0.5 text-left text-xs font-medium text-zinc-100 hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {projectName}
        </button>
      )}

      <span className="hidden sm:inline-flex shrink-0 items-center rounded-full border border-white/10 bg-zinc-900/70 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
        {formatProjectStatusLabel(projectStatus)}
      </span>
    </div>
  );
}
