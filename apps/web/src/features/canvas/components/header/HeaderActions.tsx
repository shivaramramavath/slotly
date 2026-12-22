'use client';

import * as React from 'react';
import { Loader2, MoreHorizontal, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { HeaderMoreAction } from './header.types';

export function HeaderActions({
  aiOpen,
  validating = false,
  blockingCount = 0,
  moreActions,
  onToggleAi,
  onValidate,
}: {
  aiOpen?: boolean;
  validating?: boolean;
  blockingCount?: number;
  moreActions: readonly HeaderMoreAction[];
  onToggleAi?: () => void;
  onValidate: () => void;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);

  return (
    <div className="relative flex shrink-0 items-center gap-2">
      {onToggleAi ? (
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={aiOpen}
          title="Slotly AI"
          onClick={onToggleAi}
          className={`h-8 ${aiOpen ? 'border-white/35 bg-white/10' : ''}`}
        >
          <Sparkles className="h-3.5 w-3.5 text-yellow-400 min-[900px]:mr-1.5" />
          <span className="hidden min-[900px]:inline">Slotly AI</span>
        </Button>
      ) : null}

      {moreActions.length > 0 ? (
        <div className="relative">
          <Button
            variant="secondary"
            size="sm"
            aria-label="More project actions"
            aria-expanded={menuOpen}
            title="More actions"
            onClick={() => setMenuOpen((o) => !o)}
            className="h-8 px-2"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
          {menuOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-10 z-50 w-48 rounded-xl border border-white/15 bg-[#0d0d10] p-1 shadow-2xl"
            >
              {moreActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  role="menuitem"
                  disabled={act.disabled}
                  onClick={() => {
                    setMenuOpen(false);
                    act.onSelect();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/5 disabled:opacity-50"
                >
                  {act.icon}
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <Button
        variant="primary"
        size="sm"
        disabled={validating}
        title="Validate Blueprint"
        onClick={onValidate}
        className="h-8"
      >
        {validating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin min-[900px]:mr-1.5" />
        ) : (
          <ShieldCheck className="h-3.5 w-3.5 min-[900px]:mr-1.5" />
        )}
        <span className="hidden min-[900px]:inline">
          {validating ? 'Validating...' : 'Validate Blueprint'}
        </span>
        {blockingCount > 0 ? (
          <span className="ml-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-zinc-950 px-1 font-mono text-[10px] font-semibold text-red-400">
            {blockingCount}
          </span>
        ) : null}
      </Button>
    </div>
  );
}
