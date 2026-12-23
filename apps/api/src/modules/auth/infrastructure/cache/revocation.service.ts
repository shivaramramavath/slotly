import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { ICache } from '../../../../shared/application/interfaces/cache.port.js';
import { REDIS_CLIENT } from '../../../../infrastructure/cache/cache.module.js';
import { CACHE_PORT } from '../../../../shared/common/interceptors/idempotency.interceptor.js';
import { SESSION_REPO, USER_REPO } from '../../presentation/http/guards/auth.guard.js';
import type { SessionRepository, UserRepository } from '../persistence/repositories/repositories.js';

export const KICK_CHANNEL = 'slotly:kick';

@Injectable()
export class LiveRevocationService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(CACHE_PORT) private readonly cache: ICache,
    @Inject(USER_REPO) private readonly users: UserRepository,
    @Inject(SESSION_REPO) private readonly sessions: SessionRepository,
  ) {}

  async revokeUserAccess(userId: string, reason: string): Promise<void> {
    const nextPv = await this.users.bumpPermVersion(userId);
    await this.cache.upsert(`permv:${userId}`, nextPv, 0, 86400).catch(() => {
      // If key already exists, tombstone and re-seed
    });
    await this.cache.tombstone(`permv:${userId}`, 60);
    await this.sessions.revokeAllForUser(userId, new Date());
    await this.redis.publish(
      KICK_CHANNEL,
      JSON.stringify({ userId, reason, permVersion: nextPv, at: new Date().toISOString() }),
    );
  }
}
