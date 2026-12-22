'use client';

import * as React from 'react';

/**
 * Development-only safeguard that warns when a component renders more than
 * `maxRenders` times within `windowMs`, helping catch React #185 loops early.
 */
export function useRenderLoopGuard(
  componentName: string,
  maxRenders = 40,
  windowMs = 500,
): void {
  const timestampsRef = React.useRef<number[]>([]);
  const warnedRef = React.useRef(false);

  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    const now = Date.now();
    const recent = timestampsRef.current.filter((t) => now - t < windowMs);
    recent.push(now);
    timestampsRef.current = recent;

    if (recent.length > maxRenders && !warnedRef.current) {
      warnedRef.current = true;
      console.warn(
        `[RenderLoopGuard] ${componentName} rendered ${recent.length} times in ${windowMs}ms. Check for unstable selectors or state-syncing effects.`,
      );
    }
  }
}
