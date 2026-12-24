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
import type { Redis } from 'ioredis';
import type { Server, Socket } from 'socket.io';
import { REDIS_CLIENT } from '../../../../infrastructure/cache/cache.module.js';
import { AI_TOKENS, type ILlmProvider } from '../../../ai/application/interfaces/llm-provider.port.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import { AUTH_TOKENS, type IMembershipRepository, type IUserRepository } from '../../../auth/index.js';
import {
  L1PermissionCache,
  subscribePermissionSync,
} from '../../../auth/infrastructure/cache/l1-permission-cache.js';
import { BlueprintService } from '../../application/services/blueprint.service.js';
import { authenticateDesignerSocket } from './blueprint-gateway-auth.helper.js';
import { dispatchAiAccept, dispatchAiPrompt } from './blueprint-gateway-ai.helper.js';

@WebSocketGateway({
  namespace: '/blueprint',
  cors: { origin: true, credentials: true },
})
export class BlueprintGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  @WebSocketServer()
  public server!: Server;

  private readonly l1Perms = new L1PermissionCache(2000);
  private readonly userSockets = new Map<string, Set<Socket>>();
  private readonly validationTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly socketOpCounts = new Map<string, { count: number; windowStart: number }>();
  private subRedis: Redis | null = null;

  constructor(
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AI_TOKENS.LLM_PROVIDER) private readonly llm: ILlmProvider,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.subRedis = this.redis.duplicate();
    await subscribePermissionSync(this.subRedis, this.l1Perms, (userId) => {
      const sockets = this.userSockets.get(userId);
      if (sockets) {
        for (const s of sockets) {
          s.emit('bp:kicked', { reason: 'Access revoked' });
          s.disconnect(true);
        }
        this.userSockets.delete(userId);
      }
    }).catch(() => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    for (const timer of this.validationTimers.values()) {
      clearTimeout(timer);
    }
    if (this.subRedis) {
      await this.subRedis.quit().catch(() => undefined);
    }
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const principal = await authenticateDesignerSocket(
        client,
        this.config.auth.jwtAccessSecret,
        this.users,
        this.memberships,
        this.l1Perms,
      );
      if (!principal) {
        client.disconnect(true);
        return;
      }
      client.data.principal = principal;

      let set = this.userSockets.get(principal.userId);
      if (!set) {
        set = new Set();
        this.userSockets.set(principal.userId, set);
      }
      set.add(client);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const principal = client.data.principal as AuthPrincipal | undefined;
    if (principal) {
      this.userSockets.get(principal.userId)?.delete(client);
    }
    this.socketOpCounts.delete(client.id);
  }

  private checkRateLimit(client: Socket): boolean {
    const now = Date.now();
    const rec = this.socketOpCounts.get(client.id);
    if (!rec || now - rec.windowStart > 10_000) {
      this.socketOpCounts.set(client.id, { count: 1, windowStart: now });
      return true;
    }
    if (rec.count >= 60) {
      return false;
    }
    rec.count += 1;
    return true;
  }

  private scheduleValidationPush(institutionId: string, blueprintId: string): void {
    const existing = this.validationTimers.get(blueprintId);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      this.validationTimers.delete(blueprintId);
      void this.blueprint
        .validateBlueprint(institutionId, blueprintId)
        .then((run) => {
          this.server.to(`bp:${blueprintId}`).emit('bp:validation', {
            rev: run.rev,
            summary: run.report,
          });
        })
        .catch(() => undefined);
    }, 300);

    this.validationTimers.set(blueprintId, timer);
  }

  @SubscribeMessage('bp:join')
  async onJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { blueprintId: string; lastRev?: number },
  ) {
    const principal = client.data.principal as AuthPrincipal | undefined;
    if (!principal?.institutionId) return { ok: false, error: 'UNAUTHORIZED' };

    const bp = await this.blueprint.getBlueprint(principal.institutionId, body.blueprintId);
    await client.join(`bp:${body.blueprintId}`);

    const lastRev = body.lastRev ?? -1;
    const gap = bp.rev - lastRev;
    if (lastRev < 0 || gap > 100) {
      return {
        ok: true,
        mode: 'snapshot',
        rev: bp.rev,
        state: bp.state,
        validation: bp.latestValidation?.report ?? null,
      };
    }

    const missed = await this.blueprint.listOpsSince(
      principal.institutionId,
      body.blueprintId,
      lastRev,
    );
    return {
      ok: true,
      mode: 'ops',
      rev: bp.rev,
      ops: missed.map((m) => m.op),
    };
  }

  @SubscribeMessage('bp:ops')
  async onOps(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { blueprintId: string; baseRev: number; ops: unknown[] },
  ) {
    const principal = client.data.principal as AuthPrincipal | undefined;
    if (!principal?.institutionId) return { ok: false, error: 'UNAUTHORIZED' };

    // Re-check L1 permVersion
    const l1Pv = this.l1Perms.get(principal.userId);
    if (l1Pv === null || l1Pv !== principal.permVersion) {
      client.disconnect(true);
      return { ok: false, error: 'REVOKED' };
    }

    if (!this.checkRateLimit(client)) {
      return { ok: false, error: 'RATE_LIMITED' };
    }

    try {
      const result = await this.blueprint.submitOps(
        principal,
        principal.institutionId,
        body.blueprintId,
        body.baseRev,
        body.ops,
      );

      client.to(`bp:${body.blueprintId}`).emit('bp:ops', {
        rev: result.rev,
        ops: body.ops,
        origin: 'user',
        actorId: principal.userId,
        state: result.state,
      });
      client.to(`bp:${body.blueprintId}`).emit('bp:patch', {
        blueprintId: body.blueprintId,
        rev: result.rev,
        changedNodeIds: result.touchedNodeIds,
        ops: body.ops,
        actorId: principal.userId,
      });

      this.scheduleValidationPush(principal.institutionId, body.blueprintId);
      return { ok: true, rev: result.rev, state: result.state, touchedNodeIds: result.touchedNodeIds };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error';
      const isStale = msg.includes('Stale blueprint revision');
      return {
        ok: false,
        error: isStale ? 'STALE_REV' : 'OP_FAILED',
        message: msg,
      };
    }
  }

  @SubscribeMessage('bp:select')
  onSelect(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { blueprintId: string; nodeId: string | null },
  ) {
    const principal = client.data.principal as AuthPrincipal | undefined;
    if (!principal) return;
    client.to(`bp:${body.blueprintId}`).emit('bp:presence', {
      userId: principal.userId,
      email: principal.email,
      nodeId: body.nodeId,
    });
  }

  @SubscribeMessage('ai:prompt')
  onAiPrompt(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { blueprintId: string; prompt: string; contextNodeId?: string },
  ) {
    return dispatchAiPrompt(this.server, client, this.llm, body);
  }

  @SubscribeMessage('ai:accept')
  onAiAccept(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: { blueprintId: string; proposalId: string; baseRev: number; ops: unknown[] },
  ) {
    return dispatchAiAccept(
      this.server,
      client,
      this.blueprint,
      (instId, bpId) => this.scheduleValidationPush(instId, bpId),
      body,
    );
  }

  @SubscribeMessage('ai:reject')
  onAiReject(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { blueprintId: string; proposalId: string },
  ) {
    this.server.to(`bp:${body.blueprintId}`).emit('bp:preview:clear', {
      proposalId: body.proposalId,
    });
    return { ok: true };
  }
}
