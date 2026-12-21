'use client';

import { useBlueprintStore } from '@/stores/blueprint-store';

/**
 * Facade hiding Zustand + Socket.IO + autosave details from Guided and Canvas views.
 */
export function useBlueprintFacade() {
  return useBlueprintStore();
}
