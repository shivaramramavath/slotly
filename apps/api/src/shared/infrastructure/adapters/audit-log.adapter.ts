import type { Collection, Db } from 'mongodb';
import type { AuditEntry, IAuditLog } from '../../domain/ports/audit-log.port.js';
import type { IClock } from '../../domain/ports/clock.port.js';
import type { IIdGenerator } from '../../domain/ports/id-generator.port.js';
import { SystemClock } from './clock.adapter.js';
import { UlidGenerator } from './id-generator.adapter.js';

interface AuditDocument extends Omit<AuditEntry, 'id'> {
  _id: string;
}

export class MongoAuditLog implements IAuditLog {
  private readonly col: Collection<AuditDocument>;

  constructor(
    db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {
    this.col = db.collection<AuditDocument>('audit_logs');
  }

  async record(entry: Omit<AuditEntry, 'id' | 'createdAt'>): Promise<AuditEntry> {
    const id = this.idGen.nextId();
    const createdAt = this.clock.now();
    const doc: AuditDocument = { _id: id, ...entry, createdAt };
    await this.col.insertOne(doc);
    return { id, ...entry, createdAt };
  }

  async listByInstitution(institutionId: string, limit = 50): Promise<AuditEntry[]> {
    const docs = await this.col
      .find({ institutionId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
    return docs.map(({ _id, ...rest }) => ({ id: _id, ...rest }));
  }
}
