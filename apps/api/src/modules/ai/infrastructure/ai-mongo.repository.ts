import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import { MONGO_CLIENT, REDIS_CLIENT } from '../../../shared/presentation/health.controller.js';
import type { AiProposalRecord, IAiProposalStore } from '../domain/llm-provider.port.js';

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
}
