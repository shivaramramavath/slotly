'use client';

import * as React from 'react';
import { cn } from '@/shared/lib/cn';

export interface TabItem {
  id: string;
  label: string;
  content: React.ReactNode;
}

export function Tabs({
  tabs,
  defaultTabId,
  className,
}: {
  tabs: TabItem[];
  defaultTabId?: string;
  className?: string;
}) {
  const [activeId, setActiveId] = React.useState(defaultTabId ?? tabs[0]?.id ?? '');
  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];

  return (
    <div className={cn('space-y-4', className)}>
      <div
        role="tablist"
        className="flex flex-wrap gap-1 border-b border-white/10 pb-2"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab?.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => setActiveId(tab.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60',
                isActive
                  ? 'bg-white/10 text-zinc-100'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {activeTab ? <div role="tabpanel">{activeTab.content}</div> : null}
    </div>
  );
}
