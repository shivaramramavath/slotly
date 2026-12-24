import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import type {
  DefaultsDiffItem,
  InstitutionStructureInput,
  InstitutionType,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import type { InstitutionStructureEntity } from '../../domain/entities.js';
import {
  computeDefaultsDiff,
  createDefaultTimetableDefaults,
  getLevelPreset,
  recalculateTimings,
  validateStructureLevels,
  validateTimings,
} from '../../domain/structure.rules.js';
import type { IStructureRepository } from '../../application/interfaces/structure.ports.js';

export const STRUCTURE_REPO = Symbol('STRUCTURE_REPO');
export const USED_NODE_CHECKER = Symbol('USED_NODE_CHECKER');

export interface IUsedNodeChecker {
  findUsedNodeIds(institutionId: string): Promise<Set<string>>;
}

export class NoopUsedNodeChecker implements IUsedNodeChecker {
  async findUsedNodeIds(_institutionId: string): Promise<Set<string>> {
    return new Set();
  }
}

@Injectable()
export class StructureService {
  constructor(
    @Inject(STRUCTURE_REPO) private readonly structures: IStructureRepository,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(USED_NODE_CHECKER) private readonly usedNodes: IUsedNodeChecker,
  ) {}

  async getOrCreate(
    institutionId: string,
    defaultType: InstitutionType = 'College',
  ): Promise<InstitutionStructureEntity> {
    const existing = await this.structures.findByInstitution(institutionId);
    if (existing) return existing;

    return this.structures.insert(institutionId, {
      defaultsVersion: 1,
      type: defaultType,
      academicYear: '2026–2027',
      currentTerm: 'Autumn 2026',
      yearOfStudyLabel: '1st to 4th',
      semesterLabel: '1 to 8',
      levels: getLevelPreset(defaultType),
      nodes: [],
      timetableDefaults: createDefaultTimetableDefaults(),
    });
  }

  async updateStructure(
    principal: AuthPrincipal,
    institutionId: string,
    input: InstitutionStructureInput,
  ): Promise<{
    structure: InstitutionStructureEntity;
    defaultsDiff: DefaultsDiffItem[];
  }> {
    const levelErr = validateStructureLevels(input.type, input.levels);
    if (levelErr) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: levelErr });
    }

    const recalculated = recalculateTimings(
      input.timetableDefaults.dayStart,
      input.timetableDefaults.timings,
    );
    const normalizedDefaults = {
      ...input.timetableDefaults,
      periodsPerDay: recalculated.filter((s) => s.type === 'period').length,
      timings: recalculated,
    };

    const timingErr = validateTimings(normalizedDefaults);
    if (timingErr) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: timingErr });
    }

    const existing = await this.getOrCreate(institutionId, input.type);

    // Block removal of structure nodes currently used by projects
    const nextIds = new Set(input.nodes.map((n) => n.id));
    const usedIds = await this.usedNodes.findUsedNodeIds(institutionId);
    for (const oldNode of existing.nodes) {
      if (!nextIds.has(oldNode.id) && usedIds.has(oldNode.id)) {
        throw new ConflictException({
          code: 'STRUCTURE_NODE_IN_USE',
          message: `Cannot remove "${oldNode.name}" because it is used by an existing timetable project.`,
        });
      }
    }

    const diff = computeDefaultsDiff(existing.timetableDefaults, normalizedDefaults);
    const defaultsChanged = diff.some((d) => d.changed);
    const nextDefaultsVersion = defaultsChanged
      ? existing.defaultsVersion + 1
      : existing.defaultsVersion;

    const updated = await this.structures.updateWithVersion(
      institutionId,
      existing._id,
      existing.v,
      {
        type: input.type,
        academicYear: input.academicYear,
        currentTerm: input.currentTerm,
        yearOfStudyLabel: input.yearOfStudyLabel,
        semesterLabel: input.semesterLabel,
        levels: input.levels,
        nodes: input.nodes,
        timetableDefaults: normalizedDefaults,
        defaultsVersion: nextDefaultsVersion,
      },
    );

    if (!updated) {
      throw new ConflictException({
        code: 'STALE_REV',
        message: 'Institution structure was updated concurrently; please reload.',
      });
    }

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'STRUCTURE_UPDATED',
      targetType: 'InstitutionStructure',
      targetId: updated._id,
      metadata: { defaultsChanged, defaultsVersion: nextDefaultsVersion },
    });

    return { structure: updated, defaultsDiff: diff };
  }
}
