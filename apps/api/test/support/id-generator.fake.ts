import type { IIdGenerator } from '../../src/shared/application/interfaces/id-generator.port.js';

export class FakeIdGenerator implements IIdGenerator {
  private seq = 0;

  constructor(private readonly prefix = 'id') {}

  nextId(): string {
    this.seq += 1;
    return `${this.prefix}_${String(this.seq).padStart(6, '0')}`;
  }
}
