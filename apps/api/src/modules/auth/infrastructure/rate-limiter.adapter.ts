import type { Redis } from 'ioredis';
import type { IRateLimiter } from '../domain/ports.js';

export class RedisRateLimiter implements IRateLimiter {
  constructor(private readonly redis: Redis) {}

  async consumeLoginAttempt(ip: string, email: string): Promise<{ allowed: boolean }> {
    const ipKey = `rl:login:ip:${ip}`;
    const acctKey = `rl:login:acct:${email.toLowerCase()}`;
    const [ipCount, acctCount] = await Promise.all([
      this.redis.incr(ipKey),
      this.redis.incr(acctKey),
    ]);
    if (ipCount === 1) await this.redis.expire(ipKey, 900);
    if (acctCount === 1) await this.redis.expire(acctKey, 900);

    return { allowed: ipCount <= 20 && acctCount <= 10 };
  }

  async resetAccountAttempts(email: string): Promise<void> {
    await this.redis.del(`rl:login:acct:${email.toLowerCase()}`);
  }
}
