import { Inject, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
} from '@nestjs/websockets';
import { AppConfigService } from '../../../config/config.service.js';
import type { Redis } from 'ioredis';
import type { Server, Socket } from 'socket.io';
import { REDIS_CLIENT } from '../../../shared/presentation/health.controller.js';
import { verifyAccessToken } from '../../auth/domain/tokens.js';

interface SocketAuth {
  userId: string;
  institutionId: string;
  role: string;
}

@WebSocketGateway({ namespace: '/generation', cors: { origin: true, credentials: true } })
export class GenerationGateway
  implements OnGatewayConnection, OnModuleInit, OnModuleDestroy
{
  @WebSocketServer()
  server!: Server;

  private subRedis: Redis | null = null;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      this.subRedis = this.redis.duplicate();
      await this.subRedis.psubscribe('slotly:gen_progress:*');
      this.subRedis.on('pmessage', (_pattern, _channel, message) => {
        try {
          const event = JSON.parse(message) as { institutionId?: string; runId?: string };
          if (event.institutionId && event.runId && this.server) {
            this.server
              .to(`gen:${event.institutionId}:${event.runId}`)
              .emit('gen:progress', event);
          }
        } catch {
          // ignore malformed pub/sub message
        }
      });
    } catch {
      // allow boot in unit tests without Redis
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.subRedis) {
      await this.subRedis.quit().catch(() => undefined);
    }
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        this.extractCookie(client.handshake.headers.cookie, 'slotly_access');
      if (!token) {
        client.disconnect(true);
        return;
      }
      const claims = await verifyAccessToken(token, this.config.auth.jwtAccessSecret);
      if (claims.role !== 'DESIGNER' || !claims.inst) {
        client.disconnect(true);
        return;
      }
      (client.data as { auth?: SocketAuth }).auth = {
        userId: claims.sub,
        institutionId: claims.inst,
        role: claims.role,
      };
    } catch {
      client.disconnect(true);
    }
  }

  private extractCookie(cookieHeader: string | undefined, name: string): string | undefined {
    if (!cookieHeader) return undefined;
    for (const part of cookieHeader.split(';')) {
      const [k, ...rest] = part.trim().split('=');
      if (k === name) return decodeURIComponent(rest.join('='));
    }
    return undefined;
  }

  @SubscribeMessage('gen:join')
  handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { runId: string },
  ): { ok: boolean } {
    const auth = (client.data as { auth?: SocketAuth }).auth;
    if (!auth || !body?.runId) return { ok: false };
    void client.join(`gen:${auth.institutionId}:${body.runId}`);
    return { ok: true };
  }
}
