import type { IClock } from '../../application/interfaces/clock.port.js';

export class SystemClock implements IClock {
  now(): Date {
    return new Date();
  }

  nowMs(): number {
    return Date.now();
  }
}
