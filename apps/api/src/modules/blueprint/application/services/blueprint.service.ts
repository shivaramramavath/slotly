import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  applyBlueprintOps,
  BlueprintOpSchema,
  migrateLegacyRoomAssignments,
  type BlueprintDocumentState,
  type BlueprintOp,
} from '@slotly/ops';
import type { ValidationSnapshot } from '@slotly/validation';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../shared/application/interfaces/id-generator.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import type { IBlueprintInitializer } from '../../../projects/application/services/projects.service.js';
import { PROJECTS_TOKENS, type IProjectsRepository } from '../../../projects/index.js';
import {
  BLUEPRINT_TOKENS,
  type BlueprintOpLogEntry,
  type IBlueprintCache,
  type IBlueprintRepository,
} from '../interfaces/blueprint.ports.js';
import { BlueprintAssistService } from '../use-cases/blueprint-assist/blueprint-assist.service.js';
import { RoomAllocationService } from '../../domain/room-allocation.service.js';

@Injectable()
export class BlueprintService implements IBlueprintInitializer {
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    @Inject(BLUEPRINT_TOKENS.BLUEPRINT_REPO) private readonly repo: IBlueprintRepository,
    @Inject(PROJECTS_TOKENS.PROJECTS_REPO) private readonly projects: IProjectsRepository,
    @Inject(CORE_TOKENS.ID_GEN) private readonly idGen: IIdGenerator,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(BlueprintAssistService) private readonly assist: BlueprintAssistService,
    @Optional() @Inject(RoomAllocationService) private readonly roomAllocation?: RoomAllocationService,
    @Optional() @Inject(BLUEPRINT_TOKENS.BLUEPRINT_CACHE) private readonly bpCache?: IBlueprintCache,
  ) {}

  private enqueuePerBlueprint<T>(blueprintId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(blueprintId) ?? Promise.resolve();
    const next = prev.then(task, task);
    this.queues.set(blueprintId, next);
    return next;
  }

  async initializeBlueprint(
    institutionId: string,
    projectId: string,
    blueprintId: string,
    initialState: BlueprintDocumentState,
  ): Promise<void> {
    await this.repo.initializeBlueprint(institutionId, projectId, blueprintId, initialState);
  }

  async getBlueprintState(
    institutionId: string,
    blueprintId: string,
  ): Promise<BlueprintDocumentState> {
    const state = await this.repo.getState(institutionId, blueprintId);
    if (!state) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Blueprint not found' });
    }
    return migrateLegacyRoomAssignments(state).state;
  }

  async getBlueprint(institutionId: string, blueprintId: string) {
    const [meta, rawState, latestValidation] = await Promise.all([
      this.repo.getMeta(institutionId, blueprintId),
      this.repo.getState(institutionId, blueprintId),
      this.repo.getLatestValidationRun(institutionId, blueprintId),
    ]);
    if (!meta || !rawState) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Blueprint not found' });
    }
    const { state } = migrateLegacyRoomAssignments(rawState);
    return {
      blueprintId,
      projectId: meta.projectId,
      rev: meta.rev,
      state,
      latestValidation: latestValidation
        ? {
            ...latestValidation,
            stale: latestValidation.rev !== meta.rev,
          }
        : null,
    };
  }

  listOpsSince(institutionId: string, blueprintId: string, sinceRev: number) {
    return this.repo.listOpsSince(institutionId, blueprintId, sinceRev);
  }

  submitOps(
    principal: AuthPrincipal,
    institutionId: string,
    blueprintId: string,
    baseRev: number,
    rawOps: unknown[],
  ) {
    return this.enqueuePerBlueprint(blueprintId, async () => {
      const meta = await this.repo.getMeta(institutionId, blueprintId);
      const state = await this.repo.getState(institutionId, blueprintId);
      if (!meta || !state) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Blueprint not found' });
      }

      if (baseRev !== meta.rev) {
        throw new ConflictException({
          code: 'STALE_REV',
          message: `Stale blueprint revision (expected ${meta.rev}, got ${baseRev})`,
          details: { currentRev: meta.rev },
        });
      }

      const parsedOps: BlueprintOp[] = rawOps.map((raw) => {
        const rawType = (raw as { type?: string })?.type;
        if (rawType === 'assignRoom' || rawType === 'setFixedRoom') {
          throw new BadRequestException({
            code: 'ROOM_ASSIGNMENT_RESTRICTED',
            message: 'Rooms can only be assigned to Semester and Batch nodes.',
          });
        }
        const res = BlueprintOpSchema.safeParse({
          ...(raw as Record<string, unknown>),
          actorId: principal.userId,
        });
        if (!res.success) {
          throw new BadRequestException({
            code: 'VALIDATION_FAILED',
            message: 'Invalid blueprint operation',
            details: res.error.flatten(),
          });
        }
        return res.data;
      });

      const snapshot = await this.projects
        .findLatestSnapshot(institutionId, meta.projectId)
        .catch(() => null);
      const snapRes = (snapshot?.resources as ValidationSnapshot | undefined) ?? null;

      if (this.roomAllocation) {
        for (const op of parsedOps) {
          const decision = this.roomAllocation.validateOp(state, snapRes, op);
          if (!decision.allowed) {
            throw new BadRequestException({
              code: decision.code ?? 'ROOM_ASSIGNMENT_RESTRICTED',
              message: decision.reason ?? 'Rooms can only be assigned to Semester and Batch nodes.',
            });
          }
        }
      }

      // Deduplicate idempotent opIds
      const freshOps: BlueprintOp[] = [];
      for (const op of parsedOps) {
        const exists = await this.repo.hasOpId(institutionId, blueprintId, op.opId);
        if (!exists) freshOps.push(op);
      }

      if (freshOps.length === 0) {
        return { rev: meta.rev, state, touchedNodeIds: [] };
      }

      const applied = applyBlueprintOps(state, freshOps);
      const entries: BlueprintOpLogEntry[] = freshOps.map((op, i) => ({
        _id: this.idGen.nextId(),
        institutionId,
        blueprintId,
        opId: op.opId,
        rev: meta.rev + i + 1,
        actorId: principal.userId,
        op,
        createdAt: this.clock.now(),
      }));

      const undoStacks = { ...meta.undoStacks };
      const userUndo = [...(undoStacks[principal.userId] ?? []), applied.inverseOps];
      undoStacks[principal.userId] = userUndo.slice(-50);

      const redoStacks = { ...meta.redoStacks };
      redoStacks[principal.userId] = [];

      await this.repo.appendOpsWriteThrough(
        institutionId,
        blueprintId,
        entries,
        applied.state.rev,
        applied.state,
        undoStacks,
        redoStacks,
      );
      await this.bpCache
        ?.updateHotCopy(institutionId, blueprintId, meta.rev, applied.state, applied.touchedNodeIds)
        .catch(() => undefined);

      return {
        rev: applied.state.rev,
        state: applied.state,
        touchedNodeIds: applied.touchedNodeIds,
      };
    });
  }

  undo(principal: AuthPrincipal, institutionId: string, blueprintId: string) {
    return this.enqueuePerBlueprint(blueprintId, async () => {
      const meta = await this.repo.getMeta(institutionId, blueprintId);
      const state = await this.repo.getState(institutionId, blueprintId);
      if (!meta || !state) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Blueprint not found' });
      }
      const userUndo = [...(meta.undoStacks[principal.userId] ?? [])];
      const batch = userUndo.pop();
      if (!batch || batch.length === 0) {
        return { rev: meta.rev, state, touchedNodeIds: [] };
      }

      const stamped = batch.map((op) => ({ ...op, opId: this.idGen.nextId() }));
      const applied = applyBlueprintOps(state, stamped);
      const entries: BlueprintOpLogEntry[] = stamped.map((op, i) => ({
        _id: this.idGen.nextId(),
        institutionId,
        blueprintId,
        opId: op.opId,
        rev: meta.rev + i + 1,
        actorId: principal.userId,
        op,
        createdAt: this.clock.now(),
      }));

      const undoStacks = { ...meta.undoStacks, [principal.userId]: userUndo };
      const redoStacks = {
        ...meta.redoStacks,
        [principal.userId]: [...(meta.redoStacks[principal.userId] ?? []), applied.inverseOps],
      };

      await this.repo.appendOpsWriteThrough(
        institutionId,
        blueprintId,
        entries,
        applied.state.rev,
        applied.state,
        undoStacks,
        redoStacks,
      );
      await this.bpCache
        ?.updateHotCopy(institutionId, blueprintId, meta.rev, applied.state, applied.touchedNodeIds)
        .catch(() => undefined);
      return { rev: applied.state.rev, state: applied.state, touchedNodeIds: applied.touchedNodeIds };
    });
  }

  redo(principal: AuthPrincipal, institutionId: string, blueprintId: string) {
    return this.enqueuePerBlueprint(blueprintId, async () => {
      const meta = await this.repo.getMeta(institutionId, blueprintId);
      const state = await this.repo.getState(institutionId, blueprintId);
      if (!meta || !state) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Blueprint not found' });
      }
      const userRedo = [...(meta.redoStacks[principal.userId] ?? [])];
      const batch = userRedo.pop();
      if (!batch || batch.length === 0) {
        return { rev: meta.rev, state, touchedNodeIds: [] };
      }

      const stamped = batch.map((op) => ({ ...op, opId: this.idGen.nextId() }));
      const applied = applyBlueprintOps(state, stamped);
      const entries: BlueprintOpLogEntry[] = stamped.map((op, i) => ({
        _id: this.idGen.nextId(),
        institutionId,
        blueprintId,
        opId: op.opId,
        rev: meta.rev + i + 1,
        actorId: principal.userId,
        op,
        createdAt: this.clock.now(),
      }));

      const redoStacks = { ...meta.redoStacks, [principal.userId]: userRedo };
      const undoStacks = {
        ...meta.undoStacks,
        [principal.userId]: [...(meta.undoStacks[principal.userId] ?? []), applied.inverseOps],
      };

      await this.repo.appendOpsWriteThrough(
        institutionId,
        blueprintId,
        entries,
        applied.state.rev,
        applied.state,
        undoStacks,
        redoStacks,
      );
      return { rev: applied.state.rev, state: applied.state, touchedNodeIds: applied.touchedNodeIds };
    });
  }

  validateBlueprint(institutionId: string, blueprintId: string) {
    return this.assist.validateBlueprint(institutionId, blueprintId);
  }

  autoAssign(institutionId: string, blueprintId: string) {
    return this.assist.autoAssign(institutionId, blueprintId);
  }

  getLayout(institutionId: string, blueprintId: string) {
    return this.repo.getLayout(institutionId, blueprintId);
  }

  async saveLayout(
    institutionId: string,
    blueprintId: string,
    positions: Record<string, { x: number; y: number }>,
  ) {
    await this.repo.saveLayout(institutionId, blueprintId, positions);
    return { ok: true };
  }
}
