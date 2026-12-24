import { Inject, Injectable } from '@nestjs/common';
import type { ResourceKind } from '@slotly/contracts';
import { DomainConflictError, DomainNotFoundError } from '../../../../../shared/domain/exceptions/domain.error.js';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { StructureService } from '../../../../structure/application/services/structure.service.js';
import type {
  AnyResource,
  FacultyResource,
  RoomResource,
  SubjectResource,
} from '../../../domain/entities.js';
import {
  RESOURCES_TOKENS,
  type IResourceCache,
  type IResourceRepository,
  type IResourceUsageProvider,
} from '../../interfaces/resources.ports.js';
import { validateRestoreReadiness } from '../../../domain/resource.rules.js';

@Injectable()
export class ResourceLifecycleService {
  constructor(
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly repo: IResourceRepository,
    @Inject(RESOURCES_TOKENS.USAGE_PROVIDER) private readonly usageProvider: IResourceUsageProvider,
    @Inject(RESOURCES_TOKENS.RESOURCE_CACHE) private readonly cache: IResourceCache,
    @Inject(StructureService) private readonly structureService: StructureService,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
  ) {}

  async getUsage(institutionId: string, kind: ResourceKind, id: string) {
    const found = await this.repo.findById(institutionId, kind, id);
    if (!found) {
      throw new DomainNotFoundError(`${kind} not found`);
    }
    const items = await this.usageProvider.getUsage(institutionId, kind, id);
    return {
      current: items.filter((i) => i.projectStatus !== 'PUBLISHED' && i.projectStatus !== 'ARCHIVED'),
      historical: items.filter((i) => i.projectStatus === 'PUBLISHED' || i.projectStatus === 'ARCHIVED'),
    };
  }

  async archive(principal: AuthPrincipal, institutionId: string, kind: ResourceKind, id: string) {
    const current = await this.repo.findById(institutionId, kind, id);
    if (!current) {
      throw new DomainNotFoundError(`${kind} not found`);
    }
    const updated = await this.repo.updateWithVersion(institutionId, kind, id, current.v, {
      archivedAt: this.clock.now(),
    } as Partial<AnyResource>);
    if (!updated) {
      throw new DomainConflictError('Version conflict', 'STALE_REV');
    }
    await this.cache.tombstone(institutionId, kind, id);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'RESOURCE_ARCHIVED',
      targetType: kind,
      targetId: id,
    });
    return updated;
  }

  async restore(principal: AuthPrincipal, institutionId: string, kind: ResourceKind, id: string) {
    const current = await this.repo.findById(institutionId, kind, id);
    if (!current) {
      throw new DomainNotFoundError(`${kind} not found`);
    }
    const structure = await this.structureService.getOrCreate(institutionId);
    const dept =
      kind === 'room'
        ? (current as RoomResource).ownerDepartment
        : (current as FacultyResource | SubjectResource).department;
    const cells =
      kind === 'subject' ? [] : (current as FacultyResource | RoomResource).unavailableCells;

    const readiness = validateRestoreReadiness({
      department: dept,
      unavailableCells: cells,
      structure,
    });

    const updated = await this.repo.updateWithVersion(institutionId, kind, id, current.v, {
      archivedAt: null,
    } as Partial<AnyResource>);
    if (!updated) {
      throw new DomainConflictError('Version conflict', 'STALE_REV');
    }
    await this.cache.syncAfterWrite(institutionId, kind, updated, current.v);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'RESOURCE_RESTORED',
      targetType: kind,
      targetId: id,
    });
    return { resource: updated, checks: readiness.checks };
  }

  async hardDelete(principal: AuthPrincipal, institutionId: string, kind: ResourceKind, id: string) {
    const current = await this.repo.findById(institutionId, kind, id);
    if (!current) {
      throw new DomainNotFoundError(`${kind} not found`);
    }
    const usage = await this.usageProvider.getUsage(institutionId, kind, id);
    if (usage.length > 0) {
      throw new DomainConflictError(
        'Cannot permanently delete a resource that is used in projects. Archive it instead.',
        'RESOURCE_IN_USE',
        usage,
      );
    }
    await this.repo.hardDelete(institutionId, kind, id);
    await this.cache.tombstone(institutionId, kind, id);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'RESOURCE_DELETED',
      targetType: kind,
      targetId: id,
    });
    return { ok: true };
  }
}
