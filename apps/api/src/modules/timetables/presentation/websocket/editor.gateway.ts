import { Inject, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
} from '@nestjs/websockets';
import { AppConfigService } from '../../../../config/config.service.js';
import type { CellCoord } from '@slotly/ops';
import type { Redis } from 'ioredis';
import type { Server, Socket } from 'socket.io';
import { REDIS_CLIENT } from '../../../../infrastructure/cache/cache.module.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import { AUTH_TOKENS, type IMembershipRepository, type IUserRepository } from '../../../auth/index.js';
import { verifyAccessToken } from '../../../auth/index.js';
import {
  L1PermissionCache,
  subscribePermissionSync,
} from '../../../auth/infrastructure/cache/l1-permission-cache.js';
import { TimetableService } from '../../application/services/timetable.service.js';
import { TIMETABLES_TOKENS, type ITimetableOpsRepository } from '../../application/interfaces/timetables.ports.js';

interface SocketState {
  principal: AuthPrincipal;
  draftId?: string;
}

@WebSocketGateway({ namespace: '/editor', cors: { origin: true, credentials: true } })
export class EditorGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  @WebSocketServer()
  server!: Server;

  private readonly l1 = new L1PermissionCache();
  private subRedis: Redis | null = null;

  constructor(
    @Inject(TimetableService) private readonly timetables: TimetableService,
    @Inject(TIMETABLES_TOKENS.OPS_REPO) private readonly opsRepo: ITimetableOpsRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      this.subRedis = this.redis.duplicate();
      await subscribePermissionSync(this.subRedis, this.l1, (userId) => {
        if (!this.server) return;
        for (const [, sock] of this.server.sockets.sockets) {
          const st = (sock.data as { state?: SocketState }).state;
          if (st?.principal.userId === userId) {
            sock.emit('ed:kicked', { reason: 'Permissions or status updated' });
            sock.disconnect(true);
          }
        }
      });
    } catch {
      // allow boot without Redis in unit tests
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.subRedis) {
      await this.subRedis.quit().catch(() => undefined);
    }
  }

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
      if (claims.role !== 'DESIGNER' || !claims.inst) {
        client.disconnect(true);
        return;
      }
      const mem = await this.memberships.findByUserAndInstitution(claims.inst, claims.sub);
      const user = await this.users.findById(claims.sub);
      if (!mem || mem.status !== 'ACTIVE' || !user || user.accountStatus !== 'ACTIVE') {
        client.disconnect(true);
        return;
      }
      const principal: AuthPrincipal = {
        userId: claims.sub,
        email: claims.email,
        sessionId: claims.sid,
        institutionId: claims.inst,
        role: claims.role,
        platformRole: claims.prole,
        accountStatus: user.accountStatus,
        emailVerified: Boolean(user.emailVerifiedAt),
        permVersion: claims.pv,
      };
      (client.data as { state?: SocketState }).state = { principal };
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const st = (client.data as { state?: SocketState }).state;
    if (st?.draftId && this.server) {
      this.server.to(`tt:${st.draftId}`).emit('ed:presence', {
        userId: st.principal.userId,
        email: st.principal.email,
        status: 'left',
      });
    }
  }

  emitClosed(draftId: string, reason: 'published' | 'archived'): void {
    if (!this.server) return;
    this.server.to(`tt:${draftId}`).emit('ed:closed', { reason });
  }

  @SubscribeMessage('ed:join')
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { draftId: string; lastRev?: number },
  ) {
    const st = (client.data as { state?: SocketState }).state;
    if (!st || !st.principal.institutionId || !body?.draftId) {
      return { ok: false, error: 'Unauthorized' };
    }
    const draft = await this.timetables.getVersion(st.principal.institutionId, body.draftId);
    st.draftId = draft._id;
    await client.join(`tt:${draft._id}`);

    const missed =
      typeof body.lastRev === 'number' && body.lastRev < draft.rev
        ? await this.opsRepo.listOpsSince(st.principal.institutionId, draft._id, body.lastRev)
        : [];

    this.server?.to(`tt:${draft._id}`).emit('ed:presence', {
      userId: st.principal.userId,
      email: st.principal.email,
      status: 'active',
    });

    return {
      ok: true,
      rev: draft.rev,
      cells: draft.cells,
      missedOps: missed.map((m) => m.op),
    };
  }

  @SubscribeMessage('ed:ops')
  async handleOps(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { draftId: string; baseRev: number; ops: unknown[] },
  ) {
    const st = (client.data as { state?: SocketState }).state;
    if (!st || !st.principal.institutionId) return { ok: false, error: 'Unauthorized' };

    try {
      const res = await this.timetables.submitOps(
        st.principal,
        st.principal.institutionId,
        body.draftId,
        body.baseRev,
        body.ops,
      );
      this.server?.to(`tt:${body.draftId}`).emit('ed:ops', {
        rev: res.rev,
        cells: res.cells,
        actorId: st.principal.userId,
      });
      this.server?.to(`tt:${body.draftId}`).emit('ed:validation', {
        errors: res.validation.hardViolationCount,
        warnings: res.validation.warningCount,
        info: res.validation.infoCount,
        issues: res.validation.issues,
      });
      this.server?.to(`tt:${body.draftId}`).emit('ed:status', { rev: res.rev });
      return { ok: true, rev: res.rev, validation: res.validation };
    } catch (err) {
      return {
        ok: false,
        conflict: err instanceof Error ? err.message : 'Conflict',
      };
    }
  }

  @SubscribeMessage('ed:drag:start')
  handleDragStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { draftId: string; cell: CellCoord },
  ) {
    const st = (client.data as { state?: SocketState }).state;
    if (!st || !body?.draftId) return;
    client.to(`tt:${body.draftId}`).emit('ed:cell:locked', {
      cell: body.cell,
      by: st.principal.email,
      locked: true,
    });
  }

  @SubscribeMessage('ed:drag:end')
  handleDragEnd(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { draftId: string; cell: CellCoord },
  ) {
    const st = (client.data as { state?: SocketState }).state;
    if (!st || !body?.draftId) return;
    client.to(`tt:${body.draftId}`).emit('ed:cell:locked', {
      cell: body.cell,
      by: st.principal.email,
      locked: false,
    });
  }

  @SubscribeMessage('ed:suggest')
  async handleSuggest(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { draftId: string; cell: CellCoord },
  ) {
    const st = (client.data as { state?: SocketState }).state;
    if (!st || !st.principal.institutionId) return { suggestions: [] };
    const suggestions = await this.timetables.suggestSlots(
      st.principal.institutionId,
      body.draftId,
      body.cell,
    );
    return { suggestions };
  }

  @SubscribeMessage('ed:checkpoint')
  async handleCheckpoint(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { draftId: string },
  ) {
    const st = (client.data as { state?: SocketState }).state;
    if (!st || !st.principal.institutionId) return { ok: false };
    const res = await this.timetables.checkpoint(st.principal.institutionId, body.draftId);
    this.server?.to(`tt:${body.draftId}`).emit('ed:status', { rev: res.rev, savedAt: res.savedAt });
    return { ok: true, ...res };
  }
}
