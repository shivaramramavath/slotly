'use client';

import { useBlueprintStore } from '@/features/blueprint';

/**
 * Facade hiding Zustand + Socket.IO + autosave details from Guided and Canvas views.
 */
export function useBlueprintFacade() {
  return useBlueprintStore();
}
