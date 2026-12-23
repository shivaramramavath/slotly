import { Redis } from 'ioredis';
import { MongoClient } from 'mongodb';
import { ulid } from 'ulid';
import { RedisCache } from '../../src/infrastructure/cache/redis/cache-redis.adapter.js';
import { BullMqJobQueue } from '../../src/infrastructure/messaging/bullmq/job-queue-bullmq.adapter.js';
import { MongoOutbox } from '../../src/infrastructure/messaging/outbox/outbox.adapter.js';
import { BaseRepository } from '../../src/infrastructure/database/mongodb/base.repository.js';
import { runCacheContractTests } from '../contracts/cache.contract.js';
import { runJobQueueContractTests } from '../contracts/job-queue.contract.js';
import { runOutboxContractTests } from '../contracts/outbox.contract.js';
import {
  runRepositoryContractTests,
  type SampleTenantDoc,
} from '../contracts/repository.contract.js';

const MONGO_URI =
  process.env.MONGO_URI ??
  'mongodb://localhost:27017/slotly_integration_test?replicaSet=rs0&directConnection=true';
const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

let redisClient: Redis | null = null;
let mongoClient: MongoClient | null = null;
let bullQueue: BullMqJobQueue | null = null;

runCacheContractTests(
  'RedisCache',
  async () => {
    redisClient = new Redis(REDIS_URL);
    await redisClient.flushdb();
    return new RedisCache(redisClient);
  },
  async () => {
    if (redisClient) {
      await redisClient.quit();
      redisClient = null;
    }
  },
);

runRepositoryContractTests(
  'Mongo BaseRepository',
  async () => {
    mongoClient = new MongoClient(MONGO_URI);
    await mongoClient.connect();
    const db = mongoClient.db(`slotly_test_${ulid()}`);
    return new BaseRepository<SampleTenantDoc>(db, 'contract_samples');
  },
  async () => {
    if (mongoClient) {
      await mongoClient.close();
      mongoClient = null;
    }
  },
);

runOutboxContractTests(
  'MongoOutbox',
  async () => {
    mongoClient = new MongoClient(MONGO_URI);
    await mongoClient.connect();
    const db = mongoClient.db(`slotly_outbox_${ulid()}`);
    return new MongoOutbox(db);
  },
  async () => {
    if (mongoClient) {
      await mongoClient.close();
      mongoClient = null;
    }
  },
);

runJobQueueContractTests(
  'BullMqJobQueue',
  async () => {
    const url = new URL(REDIS_URL);
    bullQueue = new BullMqJobQueue({
      host: url.hostname,
      port: Number(url.port || 6379),
    });
    return bullQueue;
  },
  async () => {
    if (bullQueue) {
      await bullQueue.close();
      bullQueue = null;
    }
  },
);
