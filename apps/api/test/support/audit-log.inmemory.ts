import type { AuditEntry, IAuditLog } from '../../src/shared/domain/ports/audit-log.port.js';
import type { IClock } from '../../src/shared/domain/ports/clock.port.js';
import type { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port.js';
import { SystemClock } from '../../src/shared/infrastructure/adapters/clock.adapter.js';
import { UlidGenerator } from '../../src/shared/infrastructure/adapters/id-generator.adapter.js';

export class InMemoryAuditLog implements IAuditLog {
  private readonly entries: AuditEntry[] = [];

  constructor(
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {}

  async record(entry: Omit<AuditEntry, 'id' | 'createdAt'>): Promise<AuditEntry> {
    const full: AuditEntry = {
      ...entry,
      id: this.idGen.nextId(),
      createdAt: this.clock.now(),
    };
    this.entries.push(full);
    return full;
  }

  async listByInstitution(institutionId: string, limit = 50): Promise<AuditEntry[]> {
    return this.entries
      .filter((e) => e.institutionId === institutionId)
      .slice(-limit)
      .reverse();
  }
}
