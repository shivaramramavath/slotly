import { describe, expect, it } from 'vitest';
import { createEmptyBlueprintState } from '@slotly/ops';
import { useBlueprintStore } from './blueprint-store';

describe('useBlueprintStore (Guided + Canvas shared sync engine)', () => {
  it('applies ops optimistically and tracks pendingOps for offline replay', () => {
    const initial = createEmptyBlueprintState();
    useBlueprintStore.getState().init('bp_test_1', initial, 0);

    useBlueprintStore.getState().enqueueOp({
      type: 'addSection',
      sectionId: 'sec_a',
      name: 'CSE-A',
      strength: 62,
    });

    const snap = useBlueprintStore.getState();
    expect(snap.state.sections).toHaveLength(1);
    expect(snap.state.sections[0]?.name).toBe('CSE-A');
    expect(snap.state.sections[0]?.strength).toBe(62);
    expect(snap.pendingOps).toHaveLength(1);
    expect(snap.syncStatus).toBe('Saving...');
  });
});
