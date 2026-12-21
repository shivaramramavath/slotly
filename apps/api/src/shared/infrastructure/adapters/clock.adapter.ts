import type { IClock } from '../../domain/ports/clock.port.js';

export class SystemClock implements IClock {
  now(): Date {
    return new Date();
  }

  nowMs(): number {
    return Date.now();
  }
}
