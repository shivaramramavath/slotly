import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, of, tap } from 'rxjs';
import type { ICache } from '../../application/interfaces/cache.port.js';
import { CORE_TOKENS } from '../../application/interfaces/tokens.js';

export const CACHE_PORT = CORE_TOKENS.CACHE;
const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;

interface StoredIdempotentResponse {
  statusCode: number;
  body: unknown;
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(@Inject(CACHE_PORT) private readonly cache: ICache) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
      return next.handle();
    }

    const rawKey = req.headers['idempotency-key'];
    const key = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!key) {
      return next.handle();
    }

    const cacheKey = `idem:${req.method}:${req.path}:${key}`;
    const existing = await this.cache.get<StoredIdempotentResponse>(cacheKey);
    if (existing && !existing.tombstone) {
      if (existing.value.statusCode === 102) {
        throw new ConflictException({
          code: 'IDEMPOTENCY_CONFLICT',
          message: 'A request with this Idempotency-Key is currently in progress',
        });
      }
      res.status(existing.value.statusCode);
      return of(existing.value.body);
    }

    const lock = await this.cache.upsert<StoredIdempotentResponse>(
      cacheKey,
      { statusCode: 102, body: null },
      0,
      60,
    );
    if (!lock.ok) {
      throw new ConflictException({
        code: 'IDEMPOTENCY_CONFLICT',
        message: 'Concurrent request with identical Idempotency-Key',
      });
    }

    return next.handle().pipe(
      tap({
        next: (body) => {
          void this.cache.upsert<StoredIdempotentResponse>(
            cacheKey,
            { statusCode: res.statusCode || 200, body },
            lock.v,
            IDEMPOTENCY_TTL_SECONDS,
          );
        },
        error: () => {
          void this.cache.tombstone(cacheKey, 10);
        },
      }),
    );
  }
}
