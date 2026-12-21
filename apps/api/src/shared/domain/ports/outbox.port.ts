export interface OutboxMessage {
  id: string;
  institutionId: string | null;
  topic: string;
  payload: Record<string, unknown>;
  status: 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED';
  attempts: number;
  nextAttemptAt: Date;
  createdAt: Date;
  sentAt?: Date;
  lastError?: string;
}

export interface IOutbox {
  enqueue(
    topic: string,
    payload: Record<string, unknown>,
    institutionId?: string | null,
  ): Promise<OutboxMessage>;
  claimBatch(limit: number): Promise<OutboxMessage[]>;
  markSent(id: string): Promise<void>;
  markFailed(id: string, error: string, nextAttemptAt: Date): Promise<void>;
}
