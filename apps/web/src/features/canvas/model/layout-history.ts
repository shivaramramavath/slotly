export interface LayoutMoveEntry {
  before: Record<string, { x: number; y: number }>;
  after: Record<string, { x: number; y: number }>;
}

export class LayoutHistoryManager {
  private undoStack: LayoutMoveEntry[] = [];
  private redoStack: LayoutMoveEntry[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 40) {
    this.maxEntries = maxEntries;
  }

  recordMove(
    before: Record<string, { x: number; y: number }>,
    after: Record<string, { x: number; y: number }>,
  ): void {
    const keys = Object.keys(after);
    const changed = keys.some(
      (id) => !before[id] || before[id]!.x !== after[id]!.x || before[id]!.y !== after[id]!.y,
    );
    if (!changed) return;
    this.undoStack.push({ before: { ...before }, after: { ...after } });
    if (this.undoStack.length > this.maxEntries) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(): Record<string, { x: number; y: number }> | null {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.redoStack.push(entry);
    return { ...entry.before };
  }

  redo(): Record<string, { x: number; y: number }> | null {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    this.undoStack.push(entry);
    return { ...entry.after };
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}
