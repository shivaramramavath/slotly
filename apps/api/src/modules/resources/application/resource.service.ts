import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AvailabilityBulkAction,
  CreateFacultyInput,
  CreateRoomInput,
  CreateSubjectInput,
  ResourceKind,
  UnavailableCell,
  UpdateAvailabilityInput,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../shared/domain/ports/audit-log.port.js';
import type { IClock } from '../../../shared/domain/ports/clock.port.js';
import { CORE_TOKENS } from '../../../shared/domain/ports/tokens.js';
import type { AuthPrincipal } from '../../auth/domain/entities.js';
import { StructureService } from '../../structure/application/structure.service.js';
import type {
  AnyResource,
  FacultyResource,
  RoomResource,
  SubjectResource,
} from '../domain/entities.js';
import {
  RESOURCES_TOKENS,
  type IResourceCache,
  type IResourceRepository,
  type ResourceListFilter,
} from '../domain/ports.js';
import { validateRoomDomainRules, validateSubjectSchedule } from '../domain/resource.rules.js';
import { ResourceLifecycleService } from './resource-lifecycle.service.js';

@Injectable()
export class ResourceService {
  constructor(
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly repo: IResourceRepository,
    @Inject(RESOURCES_TOKENS.RESOURCE_CACHE) private readonly cache: IResourceCache,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(StructureService) private readonly structureService: StructureService,
    @Inject(ResourceLifecycleService) private readonly lifecycle: ResourceLifecycleService,
  ) {}

  list(institutionId: string, kind: ResourceKind, filter: ResourceListFilter) {
    return this.repo.findMany(institutionId, kind, filter);
  }

  counts(institutionId: string) {
    return this.repo.countByKind(institutionId);
  }

  async getById(institutionId: string, kind: ResourceKind, id: string): Promise<AnyResource> {
    const found = await this.cache.getById(institutionId, kind, id, () =>
      this.repo.findById(institutionId, kind, id),
    );
    if (!found) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: `${kind} not found` });
    }
    return found;
  }

  async createFaculty(
    principal: AuthPrincipal,
    institutionId: string,
    input: CreateFacultyInput,
  ): Promise<FacultyResource> {
    const existing = await this.repo.findFacultyByFacultyId(institutionId, input.facultyId);
    if (existing) {
      throw new ConflictException({
        code: 'DUPLICATE_RESOURCE',
        message: `Faculty ID ${input.facultyId} already exists`,
      });
    }

    // Only existing subjects can be chosen as faculty qualifications
    for (const subId of input.qualifiedSubjectIds) {
      const sub = await this.repo.findById<SubjectResource>(institutionId, 'subject', subId);
      if (!sub) {
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: `Qualified subject ${subId} does not exist`,
        });
      }
    }

    const created = await this.repo.insert<FacultyResource>(institutionId, 'faculty', {
      kind: 'faculty',
      ...input,
      loginUserId: input.loginUserId ?? null,
      archivedAt: null,
      createdBy: principal.userId,
    });

    await this.cache.syncAfterWrite(institutionId, 'faculty', created, 0);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'FACULTY_CREATED',
      targetType: 'Faculty',
      targetId: created._id,
    });
    return created;
  }

  async createSubject(
    principal: AuthPrincipal,
    institutionId: string,
    input: CreateSubjectInput,
  ): Promise<SubjectResource> {
    const schedErr = validateSubjectSchedule(
      input.periodsPerWeek,
      input.consecutivePeriods,
      input.sessionsPerWeek,
    );
    if (schedErr) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: schedErr });
    }

    const dup = await this.repo.findSubjectByCodeScope(
      institutionId,
      input.code,
      input.programScope,
      input.semester,
    );
    if (dup) {
      throw new ConflictException({
        code: 'DUPLICATE_RESOURCE',
        message: `Subject code ${input.code} already exists in ${input.programScope} / ${input.semester}`,
      });
    }

    for (const facId of input.eligibleFacultyIds) {
      const fac = await this.repo.findById<FacultyResource>(institutionId, 'faculty', facId);
      if (!fac) {
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: `Eligible faculty ${facId} does not exist`,
        });
      }
    }

    const created = await this.repo.insert<SubjectResource>(institutionId, 'subject', {
      kind: 'subject',
      ...input,
      archivedAt: null,
      createdBy: principal.userId,
    });

    await this.cache.syncAfterWrite(institutionId, 'subject', created, 0);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'SUBJECT_CREATED',
      targetType: 'Subject',
      targetId: created._id,
    });
    return created;
  }

  async createRoom(
    principal: AuthPrincipal,
    institutionId: string,
    input: CreateRoomInput,
  ): Promise<{ room: RoomResource; warnings: string[] }> {
    const dup = await this.repo.findRoomByBuildingNumber(
      institutionId,
      input.building,
      input.number,
    );
    if (dup) {
      throw new ConflictException({
        code: 'DUPLICATE_RESOURCE',
        message: `Room ${input.number} in ${input.building} already exists`,
      });
    }

    let sectionStrength: number | undefined;
    let sectionName: string | undefined;
    if (input.fixedForSectionId) {
      const existingFixed = await this.repo.findRoomByFixedSection(
        institutionId,
        input.fixedForSectionId,
      );
      if (existingFixed) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: `Section already has fixed room ${existingFixed.name}`,
        });
      }
      const structure = await this.structureService.getOrCreate(institutionId);
      const secNode = structure.nodes.find((n) => n.id === input.fixedForSectionId);
      sectionStrength = secNode?.strength;
      sectionName = secNode?.name;
    }

    const check = validateRoomDomainRules({
      type: input.type,
      capacity: input.capacity,
      fixedForSectionId: input.fixedForSectionId,
      sectionStrength,
      roomName: input.name,
      sectionName,
    });
    if (check.error) {
      throw new BadRequestException({
        code: 'FACULTY_ROOM_TEACHING_FORBIDDEN',
        message: check.error,
      });
    }

    const created = await this.repo.insert<RoomResource>(institutionId, 'room', {
      kind: 'room',
      ...input,
      fixedForSectionId: input.fixedForSectionId ?? null,
      fixedForTerm: input.fixedForTerm ?? null,
      archivedAt: null,
      createdBy: principal.userId,
    });

    await this.cache.syncAfterWrite(institutionId, 'room', created, 0);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'ROOM_CREATED',
      targetType: 'Room',
      targetId: created._id,
    });

    return { room: created, warnings: check.warnings };
  }

  async updateAvailability(
    principal: AuthPrincipal,
    institutionId: string,
    kind: 'faculty' | 'room',
    id: string,
    input: UpdateAvailabilityInput,
  ) {
    const current = await this.getById(institutionId, kind, id);
    const expectedV = input.expectedV ?? current.v;
    const updated = await this.repo.updateWithVersion(institutionId, kind, id, expectedV, {
      unavailableCells: input.unavailableCells,
    } as Partial<AnyResource>);

    if (!updated) {
      throw new ConflictException({
        code: 'STALE_REV',
        message: 'Resource was modified concurrently; please reload.',
      });
    }

    await this.cache.syncAfterWrite(institutionId, kind, updated, expectedV);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'AVAILABILITY_UPDATED',
      targetType: kind,
      targetId: id,
    });
    return updated;
  }

  async applyAvailabilityBulk(
    principal: AuthPrincipal,
    institutionId: string,
    kind: 'faculty' | 'room',
    id: string,
    bulk: AvailabilityBulkAction,
  ) {
    const current = (await this.getById(institutionId, kind, id)) as FacultyResource | RoomResource;
    const structure = await this.structureService.getOrCreate(institutionId);
    const periodSlots = structure.timetableDefaults.timings
      .filter((t) => t.type === 'period')
      .map((t) => t.id);

    let nextCells: UnavailableCell[] = [...current.unavailableCells];
    if (bulk.action === 'set_all_available' || bulk.action === 'reset') {
      nextCells = [];
    } else if (bulk.action === 'mark_day_unavailable' && bulk.day) {
      const slotList = bulk.slotIds ?? periodSlots;
      const filtered = nextCells.filter((c) => c.day !== bulk.day);
      nextCells = [...filtered, ...slotList.map((slotId) => ({ day: bulk.day!, slotId }))];
    } else if (bulk.action === 'copy_day' && bulk.day && bulk.targetDay) {
      const source = nextCells.filter((c) => c.day === bulk.day);
      const filtered = nextCells.filter((c) => c.day !== bulk.targetDay);
      nextCells = [...filtered, ...source.map((c) => ({ day: bulk.targetDay!, slotId: c.slotId }))];
    }

    return this.updateAvailability(principal, institutionId, kind, id, {
      unavailableCells: nextCells,
      expectedV: current.v,
    });
  }

  getUsage(institutionId: string, kind: ResourceKind, id: string) {
    return this.lifecycle.getUsage(institutionId, kind, id);
  }

  archive(principal: AuthPrincipal, institutionId: string, kind: ResourceKind, id: string) {
    return this.lifecycle.archive(principal, institutionId, kind, id);
  }

  restore(principal: AuthPrincipal, institutionId: string, kind: ResourceKind, id: string) {
    return this.lifecycle.restore(principal, institutionId, kind, id);
  }

  hardDelete(principal: AuthPrincipal, institutionId: string, kind: ResourceKind, id: string) {
    return this.lifecycle.hardDelete(principal, institutionId, kind, id);
  }
}
