import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import { REDIS_CLIENT } from '../../../../../infrastructure/cache/cache.module.js';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type {
  AiFeedbackRecord,
  AiMessageRecord,
  AiProposalRecord,
  AiThreadRecord,
  IAiProposalStore,
} from '../../../application/interfaces/llm-provider.port.js';

@Injectable()
export class AiBudgetAndThreadStore implements IAiProposalStore {
  constructor(
    @Inject(MONGO_CLIENT) private readonly mongo: MongoClient,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async consumeDailyBudget(institutionId: string, tokens: number, limit: number): Promise<boolean> {
    const day = new Date().toISOString().slice(0, 10);
    const key = `ai:budget:${institutionId}:${day}`;
    const total = await this.redis.incrby(key, tokens);
    if (total === tokens) {
      await this.redis.expire(key, 86400);
    }
    return total <= limit;
  }

  async getDailyBudgetUsage(
    institutionId: string,
    limit: number,
  ): Promise<{ used: number; limit: number; percent: number }> {
    const day = new Date().toISOString().slice(0, 10);
    const key = `ai:budget:${institutionId}:${day}`;
    const raw = await this.redis.get(key);
    const used = Number(raw ?? 0) || 0;
    const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    return { used, limit, percent };
  }

  async saveProposal(record: AiProposalRecord): Promise<void> {
    await this.mongo.db().collection<AiProposalRecord>('ai_proposals').insertOne(record);
  }

  async findProposal(institutionId: string, proposalId: string): Promise<AiProposalRecord | null> {
    return this.mongo
      .db()
      .collection<AiProposalRecord>('ai_proposals')
      .findOne({ _id: proposalId, institutionId });
  }

  async markProposalStatus(
    institutionId: string,
    proposalId: string,
    status: 'ACCEPTED' | 'REJECTED',
  ): Promise<void> {
    await this.mongo
      .db()
      .collection<AiProposalRecord>('ai_proposals')
      .updateOne({ _id: proposalId, institutionId }, { $set: { status } });
  }

  async saveThreadMetadata(params: {
    institutionId: string;
    userId: string;
    blueprintId: string;
    lastProposalId: string;
    rev: number;
  }): Promise<void> {
    const threadId = `${params.institutionId}:${params.userId}:${params.blueprintId}`;
    await this.mongo
      .db()
      .collection<{ _id: string } & Record<string, unknown>>('ai_threads')
      .updateOne(
        { _id: threadId },
        {
          $set: {
            institutionId: params.institutionId,
            userId: params.userId,
            blueprintId: params.blueprintId,
            lastProposalId: params.lastProposalId,
            rev: params.rev,
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );
  }

  async listThreads(
    institutionId: string,
    userId: string,
    projectId: string,
  ): Promise<AiThreadRecord[]> {
    return this.mongo
      .db()
      .collection<AiThreadRecord>('ai_threads')
      .find({ institutionId, userId, projectId })
      .sort({ updatedAt: -1 })
      .limit(50)
      .toArray();
  }

  async upsertThread(
    thread: Omit<AiThreadRecord, 'createdAt' | 'updatedAt'>,
  ): Promise<AiThreadRecord> {
    const now = new Date();
    await this.mongo
      .db()
      .collection<AiThreadRecord>('ai_threads')
      .updateOne(
        { _id: thread._id, institutionId: thread.institutionId },
        {
          $set: {
            projectId: thread.projectId,
            blueprintId: thread.blueprintId,
            userId: thread.userId,
            title: thread.title,
            lastProposalId: thread.lastProposalId,
            rev: thread.rev,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );
    return { ...thread, createdAt: now, updatedAt: now };
  }

  async renameThread(institutionId: string, threadId: string, title: string): Promise<void> {
    await this.mongo
      .db()
      .collection<AiThreadRecord>('ai_threads')
      .updateOne({ _id: threadId, institutionId }, { $set: { title, updatedAt: new Date() } });
  }

  async deleteThread(institutionId: string, threadId: string): Promise<void> {
    await Promise.all([
      this.mongo.db().collection<AiThreadRecord>('ai_threads').deleteOne({ _id: threadId, institutionId }),
      this.mongo.db().collection<AiMessageRecord>('ai_messages').deleteMany({ threadId, institutionId }),
    ]);
  }

  async saveMessage(msg: AiMessageRecord): Promise<void> {
    await this.mongo.db().collection<AiMessageRecord>('ai_messages').insertOne(msg);
  }

  async listMessages(institutionId: string, threadId: string): Promise<AiMessageRecord[]> {
    return this.mongo
      .db()
      .collection<AiMessageRecord>('ai_messages')
      .find({ institutionId, threadId })
      .sort({ createdAt: 1 })
      .limit(200)
      .toArray();
  }

  async saveFeedback(fb: AiFeedbackRecord): Promise<void> {
    await this.mongo.db().collection<AiFeedbackRecord>('ai_feedback').insertOne(fb);
  }
}
