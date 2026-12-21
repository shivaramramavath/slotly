import { Inject } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
} from '@nestjs/websockets';
import { AppConfigService } from '../../../config/config.service.js';
import type { Server, Socket } from 'socket.io';
import { AUTH_TOKENS, type IMembershipRepository } from '../../auth/domain/ports.js';
import { verifyAccessToken } from '../../auth/domain/tokens.js';

interface LiveAuth {
  userId: string;
  institutionId: string;
  role: string;
}

@WebSocketGateway({ namespace: '/live', cors: { origin: true, credentials: true } })
export class LiveGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  private extractCookie(header: string | undefined, name: string): string | undefined {
    if (!header) return undefined;
    for (const part of header.split(';')) {
      const idx = part.indexOf('=');
      if (idx > 0 && part.slice(0, idx).trim() === name) {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
    return undefined;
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
      if (!claims.inst || !['FACULTY', 'STUDENT', 'VIEWER'].includes(claims.role ?? '')) {
        client.disconnect(true);
        return;
      }
      const mem = await this.memberships.findByUserAndInstitution(claims.inst, claims.sub);
      if (!mem || mem.status !== 'ACTIVE') {
        client.disconnect(true);
        return;
      }
      const auth: LiveAuth = {
        userId: claims.sub,
        institutionId: claims.inst,
        role: claims.role ?? 'VIEWER',
      };
      (client.data as { auth?: LiveAuth }).auth = auth;
      await client.join(`live:${auth.institutionId}`);
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('live:join')
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { scope?: string },
  ) {
    const auth = (client.data as { auth?: LiveAuth }).auth;
    if (!auth) return { ok: false };
    if (body?.scope) {
      await client.join(`live:${auth.institutionId}:${body.scope}`);
    }
    return { ok: true };
  }

  emitPublished(institutionId: string, projectId: string, version: number): void {
    if (!this.server) return;
    this.server.to(`live:${institutionId}`).emit('pub:updated', { projectId, version });
  }
}
