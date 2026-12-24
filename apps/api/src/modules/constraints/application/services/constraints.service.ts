import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { UpdateConstraintSetInput } from '@slotly/contracts';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../shared/application/interfaces/id-generator.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import {
  buildDefaultHardRules,
  buildDefaultLimits,
  buildDefaultSoftPreferences,
  type ConstraintSetEntity,
} from '../../domain/entities.js';
import { CONSTRAINTS_TOKENS, type IConstraintSetsRepository } from '../interfaces/constraints.ports.js';

export interface ResetOverrideItem {
  key: string;
  label: string;
  from: string;
  to: string;
}

@Injectable()
export class ConstraintsService {
  constructor(
    @Inject(CONSTRAINTS_TOKENS.REPO) private readonly repo: IConstraintSetsRepository,
    @Inject(CORE_TOKENS.ID_GEN) private readonly idGen: IIdGenerator,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
  ) {}

  async getProjectConstraints(
    institutionId: string,
    projectId: string,
  ): Promise<ConstraintSetEntity> {
    const existing = await this.repo.findLatestByProject(institutionId, projectId);
    if (existing) return existing;

    const now = this.clock.now();
    const initial: ConstraintSetEntity = {
      _id: this.idGen.nextId(),
      institutionId,
      projectId,
      version: 1,
      versionLabel: 'c1',
      hardRules: buildDefaultHardRules(),
      softPreferences: buildDefaultSoftPreferences(),
      limits: buildDefaultLimits(6),
      updatedBy: 'system',
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    return this.repo.saveNewVersion(initial);
  }

  async updateProjectConstraints(
    institutionId: string,
    actorId: string,
    projectId: string,
    input: UpdateConstraintSetInput,
  ): Promise<ConstraintSetEntity> {
    const current = await this.getProjectConstraints(institutionId, projectId);
    const now = this.clock.now();

    const nextHard = current.hardRules.map((rule) => {
      const patch = input.hardRules?.find((h) => h.id === rule.id);
      if (!patch) return rule;
      if (rule.type === 'REQUIRED' && !patch.enabled) {
        throw new BadRequestException({
          code: 'REQUIRED_CONSTRAINT_LOCKED',
          message: `Required rule "${rule.title}" cannot be turned off.`,
        });
      }
      return {
        ...rule,
        enabled: patch.enabled,
        source: (patch.enabled ? 'INHERITED' : 'OVERRIDDEN') as 'INHERITED' | 'OVERRIDDEN',
      };
    });

    const nextSoft = current.softPreferences.map((pref) => {
      const patch = input.softPreferences?.find((s) => s.id === pref.id);
      if (!patch) return pref;
      return {
        ...pref,
        enabled: patch.enabled,
        priority: patch.enabled ? (patch.priority ?? pref.priority ?? 'Medium') : null,
        source: (pref.source === 'OPTIONAL' ? 'OPTIONAL' : 'INHERITED') as
          | 'INHERITED'
          | 'OVERRIDDEN'
          | 'OPTIONAL',
      };
    });

    const nextLimits = current.limits.map((lim) => {
      const patch = input.limits?.find((l) => l.key === lim.key);
      if (!patch) return lim;

      if (
        patch.current !== null &&
        lim.institutionMax !== null &&
        patch.current > lim.institutionMax
      ) {
        throw new BadRequestException({
          code: 'CONSTRAINT_OVERRIDE_EXCEEDS_INSTITUTION',
          limitKey: lim.key,
          message: `Not allowed. A project cannot go above the institution rule of ${lim.institutionMax}.`,
        });
      }

      if (lim.type === 'REQUIRED' && patch.current !== lim.institutionDefault) {
        throw new BadRequestException({
          code: 'REQUIRED_LIMIT_LOCKED',
          limitKey: lim.key,
          message: `Mandatory institution rule "${lim.label}" cannot be changed.`,
        });
      }

      const isOverridden = patch.current !== lim.institutionDefault;
      return {
        ...lim,
        current: patch.current,
        source: (isOverridden ? 'OVERRIDDEN' : 'INHERITED') as 'INHERITED' | 'OVERRIDDEN',
      };
    });

    const nextVersion = current.version + 1;
    const saved = await this.repo.saveNewVersion({
      _id: this.idGen.nextId(),
      institutionId,
      projectId,
      version: nextVersion,
      versionLabel: `c${nextVersion}`,
      hardRules: nextHard,
      softPreferences: nextSoft,
      limits: nextLimits,
      updatedBy: actorId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'constraints.updated',
      targetType: 'constraint_set',
      targetId: saved._id,
      metadata: { projectId, versionLabel: saved.versionLabel },
    });

    return saved;
  }

  async previewReset(
    institutionId: string,
    projectId: string,
  ): Promise<{ overrides: ResetOverrideItem[] }> {
    const current = await this.getProjectConstraints(institutionId, projectId);
    const overrides: ResetOverrideItem[] = [];

    for (const lim of current.limits) {
      if (lim.source === 'OVERRIDDEN') {
        overrides.push({
          key: lim.key,
          label: `${lim.label} (${lim.group.toLowerCase()})`,
          from: lim.current === null ? 'Not set' : String(lim.current),
          to: lim.institutionDefault === null ? 'Not set' : String(lim.institutionDefault),
        });
      }
    }
    for (const h of current.hardRules) {
      if (h.source === 'OVERRIDDEN') {
        overrides.push({
          key: h.id,
          label: h.title,
          from: h.enabled ? 'On' : 'Off',
          to: 'On',
        });
      }
    }
    return { overrides };
  }

  async resetToDefaults(
    institutionId: string,
    actorId: string,
    projectId: string,
  ): Promise<ConstraintSetEntity> {
    const current = await this.getProjectConstraints(institutionId, projectId);
    const now = this.clock.now();
    const nextVersion = current.version + 1;
    const saved = await this.repo.saveNewVersion({
      _id: this.idGen.nextId(),
      institutionId,
      projectId,
      version: nextVersion,
      versionLabel: `c${nextVersion}`,
      hardRules: buildDefaultHardRules(),
      softPreferences: buildDefaultSoftPreferences(),
      limits: buildDefaultLimits(6),
      updatedBy: actorId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'constraints.reset',
      targetType: 'constraint_set',
      targetId: saved._id,
      metadata: { projectId, versionLabel: saved.versionLabel },
    });

    return saved;
  }
}
