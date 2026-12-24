import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SaveVersionInput } from '@slotly/contracts';
import {
  applyTimetableOpsToGrid,
  upcastTimetableOp,
  type CellCoord,
  type TimetableDocumentState,
  type TimetableGridCell,
  type TimetableOp,
} from '@slotly/ops';
import {
  evaluateCandidate,
  type CandidateConstraintOptions,
  type CandidateValidationReport,
} from '@slotly/validation';
import { TimetableValidationService } from '../use-cases/timetable-validation/timetable-validation.service.js';
import { TimetableVersionsService } from '../use-cases/timetable-versions/timetable-versions.service.js';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import { BlueprintService } from '../../../blueprint/application/services/blueprint.service.js';
import { ConstraintsService } from '../../../constraints/application/services/constraints.service.js';
import { ProjectsService } from '../../../projects/application/services/projects.service.js';
import type { TimetableVersionEntity } from '../../domain/entities.js';
import {
  TIMETABLES_TOKENS,
  type IOccupancyIndex,
  type ITimetableOpsRepository,
  type ITimetableVersionsStore,
} from '../interfaces/timetables.ports.js';

@Injectable()
export class TimetableService {
  private readonly draftQueues = new Map<string, Promise<unknown>>();

  constructor(
    @Inject(TIMETABLES_TOKENS.VERSIONS_REPO)
    private readonly versions: ITimetableVersionsStore,
    @Inject(TIMETABLES_TOKENS.OPS_REPO)
    private readonly opsRepo: ITimetableOpsRepository,
    @Inject(TIMETABLES_TOKENS.OCCUPANCY_INDEX)
    private readonly occupancy: IOccupancyIndex,
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(ConstraintsService) private readonly constraints: ConstraintsService,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(TimetableVersionsService) private readonly versionsService: TimetableVersionsService,
    @Inject(TimetableValidationService) private readonly validationService: TimetableValidationService,
  ) {}

  private enqueuePerDraft<T>(draftId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.draftQueues.get(draftId) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.draftQueues.set(draftId, next);
    void next
      .finally(() => {
        if (this.draftQueues.get(draftId) === next) {
          this.draftQueues.delete(draftId);
        }
      })
      .catch(() => undefined);
    return next;
  }

  private async getConstraintOpts(
    institutionId: string,
    projectId: string,
    periodsPerDay: number,
  ): Promise<CandidateConstraintOptions> {
    const cset = await this.constraints.getProjectConstraints(institutionId, projectId);
    const workloadRule = cset.hardRules.find((h) => h.id === 'HARD_FACULTY_WORKLOAD_LIMIT');
    const getLimit = (key: string, fallback: number) =>
      cset.limits.find((l) => l.key === key)?.current ?? fallback;
    return {
      workloadHardLimitEnabled: workloadRule?.enabled ?? true,
      facultyMaxPeriodsPerDay: getLimit('FACULTY_MAX_PERIODS_PER_DAY', 6),
      facultyMaxConsecutive: getLimit('FACULTY_MAX_CONSECUTIVE', 4),
      sectionMaxPeriodsPerDay: getLimit('SECTION_MAX_PERIODS_PER_DAY', periodsPerDay),
      sectionMaxConsecutive: getLimit('SECTION_MAX_CONSECUTIVE', 4),
      labRequiredConsecutive: getLimit('LAB_REQUIRED_CONSECUTIVE', 2),
    };
  }

  async getVersion(institutionId: string, versionId: string): Promise<TimetableVersionEntity> {
    const v = await this.versions.findById(institutionId, versionId);
    if (!v) throw new NotFoundException('Timetable version not found');
    return v;
  }

  async getLatestDraftForProject(
    institutionId: string,
    projectId: string,
  ): Promise<TimetableVersionEntity> {
    const draft = await this.versions.findLatestDraft(institutionId, projectId);
    if (!draft) throw new NotFoundException('No active draft timetable for this project');
    return draft;
  }

  async listVersions(institutionId: string, projectId: string): Promise<TimetableVersionEntity[]> {
    return this.versions.listByProject(institutionId, projectId);
  }

  async submitOps(
    principal: AuthPrincipal,
    institutionId: string,
    draftId: string,
    baseRev: number,
    rawOps: unknown[],
  ): Promise<{
    rev: number;
    cells: TimetableGridCell[];
    validation: CandidateValidationReport;
  }> {
    return this.enqueuePerDraft(draftId, async () => {
      const draft = await this.versions.findById(institutionId, draftId);
      if (!draft) throw new NotFoundException('Timetable draft not found');
      if (draft.status !== 'Draft') {
        throw new ForbiddenException({
          code: 'IMMUTABLE_VERSION',
          message: `${draft.status} versions are immutable. Create a new draft to edit.`,
        });
      }

      if (baseRev !== draft.rev) {
        throw new ConflictException({
          code: 'STALE_REV',
          message: `Stale timetable revision (expected ${draft.rev}, got ${baseRev})`,
          currentRev: draft.rev,
        });
      }

      const parsedOps: TimetableOp[] = rawOps.map((raw) => {
        try {
          return upcastTimetableOp({
            ...(raw as Record<string, unknown>),
            actorId: principal.userId,
          });
        } catch (err) {
          throw new BadRequestException({
            code: 'INVALID_TIMETABLE_OP',
            message: err instanceof Error ? err.message : 'Invalid timetable operation',
          });
        }
      });

      const freshOps: TimetableOp[] = [];
      for (const op of parsedOps) {
        const exists = await this.opsRepo.hasOpId(institutionId, draftId, op.opId);
        if (!exists) freshOps.push(op);
      }

      const { project, snapshot } = await this.projects.getProject(institutionId, draft.projectId);
      const bp = await this.blueprint.getBlueprint(institutionId, project.blueprintId);
      if (!snapshot) throw new NotFoundException('Project snapshot not found');
      const periodsPerDay =
        snapshot.overrides.periodsPerDay ?? snapshot.timetableDefaults.periodsPerDay ?? 6;
      const constraintOpts = await this.getConstraintOpts(
        institutionId,
        project._id,
        periodsPerDay,
      );

      if (freshOps.length === 0) {
        const validation = evaluateCandidate(
          snapshot.resources,
          bp.state,
          draft.cells,
          constraintOpts,
        );
        return { rev: draft.rev, cells: draft.cells, validation };
      }

      // Locked cell guard
      for (const op of freshOps) {
        const coord =
          op.type === 'moveCell'
            ? op.from
            : op.type === 'swapCells'
              ? op.a
              : op.type === 'unlockCell' || op.type === 'lockCell'
                ? null
                : op.target;
        if (coord) {
          const cell = draft.cells.find(
            (c) =>
              c.sectionId === coord.sectionId &&
              c.day === coord.day &&
              c.period === coord.period,
          );
          if (cell?.locked) {
            throw new BadRequestException({
              code: 'CELL_LOCKED',
              message: 'Locked cell cannot be modified or moved.',
            });
          }
        }
      }

      // Redis Lua atomic occupancy check for moveCell ops
      let luaRev = draft.rev;
      for (const op of freshOps) {
        if (op.type === 'moveCell') {
          const src = draft.cells.find(
            (c) =>
              c.sectionId === op.from.sectionId &&
              c.day === op.from.day &&
              c.period === op.from.period,
          );
          if (src) {
            let res = await this.occupancy.atomicMoveCheckAndCommit(draftId, luaRev, {
              facultyId: src.facultyId,
              roomId: src.roomId,
              sectionId: src.sectionId,
              fromSlot: `${op.from.day}::${op.from.period}`,
              toSlot: `${op.to.day}::${op.to.period}`,
            });
            if (!res.ok && res.code === 'NOT_SEEDED') {
              await this.occupancy.seedFromGrid(draftId, luaRev, draft.cells);
              res = await this.occupancy.atomicMoveCheckAndCommit(draftId, luaRev, {
                facultyId: src.facultyId,
                roomId: src.roomId,
                sectionId: src.sectionId,
                fromSlot: `${op.from.day}::${op.from.period}`,
                toSlot: `${op.to.day}::${op.to.period}`,
              });
            }
            if (!res.ok) {
              const facName =
                snapshot.resources.faculty.find((f) => f.id === src.facultyId)?.name ??
                src.facultyId;
              const holderName =
                bp.state.sections.find((s) => s.sectionId === res.holder)?.name ?? res.holder;
              const msg =
                res.code === 'FACULTY_CONFLICT'
                  ? `${facName} busy · ${holderName ?? 'another section'}`
                  : res.code === 'ROOM_CONFLICT'
                    ? `Room busy · ${holderName ?? 'another section'}`
                    : res.code === 'SECTION_CONFLICT'
                      ? `Section already has a class at ${op.to.day} P${op.to.period}`
                      : `Stale revision (${res.code})`;
              throw new ConflictException({ code: res.code, message: msg });
            }
            luaRev = res.nextRev;
          }
        }
      }

      const currentState: TimetableDocumentState = { rev: draft.rev, cells: draft.cells };
      const nextState = applyTimetableOpsToGrid(currentState, freshOps);
      const validation = evaluateCandidate(
        snapshot.resources,
        bp.state,
        nextState.cells,
        constraintOpts,
      );

      if (!validation.valid) {
        // Re-seed occupancy index back to durable pre-op state
        await this.occupancy.seedFromGrid(draftId, draft.rev, draft.cells);
        const firstErr = validation.issues.find((i) => i.severity === 'error');
        throw new ConflictException({
          code: 'VALIDATION_CONFLICT',
          message: firstErr?.message ?? 'Move violates a hard constraint.',
          issues: validation.issues,
        });
      }

      // Write-through op log with w:majority BEFORE acking
      await this.opsRepo.appendOpsWithMajority(
        freshOps.map((op, idx) => ({
          institutionId,
          draftId,
          seq: draft.rev + idx + 1,
          opId: op.opId,
          schemaVersion: op.schemaVersion,
          op,
          actorId: principal.userId,
        })),
      );

      await this.versions.updateDraftGrid(institutionId, draftId, nextState.rev, nextState.cells);
      return { rev: nextState.rev, cells: nextState.cells, validation };
    });
  }

  async suggestSlots(
    institutionId: string,
    draftId: string,
    from: CellCoord,
  ): Promise<Array<{ day: string; period: number; reason: string }>> {
    const draft = await this.getVersion(institutionId, draftId);
    return this.validationService.suggestSlots(institutionId, draft, from);
  }

  async checkpoint(
    institutionId: string,
    draftId: string,
  ): Promise<{ rev: number; savedAt: string }> {
    const draft = await this.getVersion(institutionId, draftId);
    const tail = await this.opsRepo.listOpsSince(institutionId, draftId, draft.rev);
    if (tail.length > 0 && draft.status === 'Draft') {
      const next = applyTimetableOpsToGrid(
        { rev: draft.rev, cells: draft.cells },
        tail.map((t) => t.op),
      );
      await this.versions.updateDraftGrid(institutionId, draftId, next.rev, next.cells);
      return { rev: next.rev, savedAt: this.clock.now().toISOString() };
    }
    return { rev: draft.rev, savedAt: this.clock.now().toISOString() };
  }

  async finalValidation(institutionId: string, draftId: string) {
    const draft = await this.getVersion(institutionId, draftId);
    return this.validationService.finalValidation(institutionId, draft);
  }

  async saveVersion(
    institutionId: string,
    actorId: string,
    draftId: string,
    input: SaveVersionInput,
  ): Promise<TimetableVersionEntity> {
    const check = await this.finalValidation(institutionId, draftId);
    return this.versionsService.saveVersion(institutionId, actorId, check, input);
  }

  restoreVersion(
    institutionId: string,
    actorId: string,
    projectId: string,
    versionId: string,
  ): Promise<TimetableVersionEntity> {
    return this.versionsService.restoreVersion(institutionId, actorId, projectId, versionId);
  }

  diffVersions(
    institutionId: string,
    projectId: string,
    versionAId: string,
    versionBId: string,
  ): Promise<{ moved: number; facultyChanged: number; roomsChanged: number }> {
    return this.versionsService.diffVersions(institutionId, projectId, versionAId, versionBId);
  }

  exportWorkbook(
    institutionId: string,
    projectId: string,
    versionId: string,
  ): Promise<{ filename: string; buffer: Buffer }> {
    return this.versionsService.exportWorkbook(institutionId, projectId, versionId);
  }
}
