import type { IClock } from '../../src/shared/application/interfaces/clock.port.js';

export class FakeClock implements IClock {
  private currentMs: number;

  constructor(initialDate: Date = new Date('2026-01-01T00:00:00.000Z')) {
    this.currentMs = initialDate.getTime();
  }

  now(): Date {
    return new Date(this.currentMs);
  }

  nowMs(): number {
    return this.currentMs;
  }

  advanceBy(ms: number): void {
    this.currentMs += ms;
  }

  setNow(date: Date): void {
    this.currentMs = date.getTime();
  }
}
