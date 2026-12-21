import type { JobsOptions } from 'bullmq';
import type { Db } from 'mongodb';
import { ulid } from 'ulid';
import { jobIds } from '../../common/idempotency.js';

export interface OutboxRecord {
  _id: string;
  institutionId?: string | null;
  topic: string;
  payload: Record<string, unknown>;
}

export interface EmailQueueEnqueuer {
  add(name: string, data: Record<string, unknown>, opts?: JobsOptions): Promise<unknown>;
}

export async function pollAndRelayOutboxOnce(deps: {
  db: Db;
  emailQueue: EmailQueueEnqueuer;
  defaultJobOptions: JobsOptions;
}): Promise<boolean> {
  const msg = await deps.db.collection<OutboxRecord>('outbox').findOneAndUpdate(
    { status: 'PENDING', nextAttemptAt: { $lte: new Date() } },
    { $set: { status: 'PROCESSING' }, $inc: { attempts: 1 } },
    { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
  );
  if (!msg) return false;

  if (msg.topic === 'email.send') {
    const payload = msg.payload as {
      to: string;
      templateKey: string;
      params?: Record<string, unknown>;
      invitationId?: string;
    };
    const emailLogId = ulid();
    const now = new Date();
    await deps.db.collection<{ _id: string } & Record<string, unknown>>('email_log').insertOne({
      _id: emailLogId,
      institutionId: msg.institutionId ?? null,
      to: payload.to,
      templateKey: payload.templateKey,
      params: payload.params ?? {},
      invitationId: payload.invitationId ?? null,
      status: 'queued',
      createdAt: now,
      updatedAt: now,
    });
    await deps.emailQueue.add(
      'send-template',
      {
        emailLogId,
        institutionId: msg.institutionId ?? undefined,
        to: payload.to,
        templateKey: payload.templateKey,
        params: payload.params ?? {},
        invitationId: payload.invitationId,
      },
      {
        ...deps.defaultJobOptions,
        jobId: jobIds.email(emailLogId),
      },
    );
  }

  await deps.db
    .collection<OutboxRecord>('outbox')
    .updateOne({ _id: msg._id }, { $set: { status: 'SENT', sentAt: new Date() } });

  return true;
}
