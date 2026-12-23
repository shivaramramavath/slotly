import type { Redis } from 'ioredis';
import type { IRateLimiter } from '../../application/interfaces/auth.ports.js';

export class RedisRateLimiter implements IRateLimiter {
  constructor(
    private readonly redis: Redis,
    private readonly maxAccountAttempts = 10,
    private readonly lockoutMinutes = 15,
  ) {}

  async consumeLoginAttempt(ip: string, email: string): Promise<{ allowed: boolean }> {
    const ttlSeconds = this.lockoutMinutes * 60;
    const ipKey = `rl:login:ip:${ip}`;
    const acctKey = `rl:login:acct:${email.toLowerCase()}`;
    const [ipCount, acctCount] = await Promise.all([
      this.redis.incr(ipKey),
      this.redis.incr(acctKey),
    ]);
    if (ipCount === 1) await this.redis.expire(ipKey, ttlSeconds);
    if (acctCount === 1) await this.redis.expire(acctKey, ttlSeconds);

    return {
      allowed: ipCount <= this.maxAccountAttempts * 2 && acctCount <= this.maxAccountAttempts,
    };
  }

  async resetAccountAttempts(email: string): Promise<void> {
    await this.redis.del(`rl:login:acct:${email.toLowerCase()}`);
  }
}
