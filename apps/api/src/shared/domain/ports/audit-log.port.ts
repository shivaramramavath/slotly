export interface AuditEntry {
  id: string;
  institutionId: string | null;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
  requestId?: string;
  createdAt: Date;
}

export interface IAuditLog {
  record(entry: Omit<AuditEntry, 'id' | 'createdAt'>): Promise<AuditEntry>;
  listByInstitution(institutionId: string, limit?: number): Promise<AuditEntry[]>;
}
