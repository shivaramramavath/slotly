import { Inject } from '@nestjs/common';
import {
  ConnectedSocket,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
} from '@nestjs/websockets';
import { AppConfigService } from '../../../../config/config.service.js';
import type { Server, Socket } from 'socket.io';
import { verifyAccessToken } from '../../../auth/index.js';
import type { InAppNotificationEntity, IUserNotifier } from '../../application/interfaces/notifications.ports.js';

@WebSocketGateway({ namespace: '/user', cors: { origin: true, credentials: true } })
export class UserGateway implements OnGatewayConnection, IUserNotifier {
  @WebSocketServer()
  server!: Server;

  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {}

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
      (client.data as { userId?: string }).userId = claims.sub;
      await client.join(`user:${claims.sub}`);
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('user:ping')
  handlePing(@ConnectedSocket() client: Socket) {
    return { ok: true, userId: (client.data as { userId?: string }).userId ?? null };
  }

  emitNotification(userId: string, notification: InAppNotificationEntity): void {
    if (!this.server) return;
    this.server.to(`user:${userId}`).emit('notif:new', notification);
  }
}
