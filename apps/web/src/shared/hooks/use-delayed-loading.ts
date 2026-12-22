'use client';

import * as React from 'react';

export function useDelayedLoading(
  isLoading: boolean,
  {
    delayMs = 180,
    minVisibleMs = 300,
  }: { delayMs?: number; minVisibleMs?: number } = {},
): boolean {
  const [visible, setVisible] = React.useState(false);
  const shownAtRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (isLoading) {
      if (visible) return;
      const timer = setTimeout(() => {
        shownAtRef.current = Date.now();
        setVisible(true);
      }, delayMs);
      return () => clearTimeout(timer);
    }

    if (!visible) return;
    const elapsed = shownAtRef.current ? Date.now() - shownAtRef.current : minVisibleMs;
    const remaining = Math.max(0, minVisibleMs - elapsed);
    const timer = setTimeout(() => {
      shownAtRef.current = null;
      setVisible(false);
    }, remaining);
    return () => clearTimeout(timer);
  }, [isLoading, visible, delayMs, minVisibleMs]);

  return visible;
}
