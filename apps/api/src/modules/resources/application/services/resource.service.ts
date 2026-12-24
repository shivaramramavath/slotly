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
  UpdateFacultyInput,
  UpdateRoomInput,
  UpdateSubjectInput,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import { StructureService } from '../../../structure/application/services/structure.service.js';
import type {
  AnyResource,
  FacultyResource,
  RoomResource,
  SubjectResource,
} from '../../domain/entities.js';
import {
  RESOURCES_TOKENS,
  type IResourceCache,
  type IResourceRepository,
  type ResourceListFilter,
} from '../interfaces/resources.ports.js';
import { validateRoomDomainRules, validateSubjectSchedule } from '../../domain/resource.rules.js';
import { ResourceLifecycleService } from '../use-cases/resource-lifecycle/resource-lifecycle.service.js';
import { ResourceQualificationService } from '../use-cases/resource-qualification/resource-qualification.service.js';

@Injectable()
export class ResourceService {
  constructor(
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly repo: IResourceRepository,
    @Inject(RESOURCES_TOKENS.RESOURCE_CACHE) private readonly cache: IResourceCache,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(StructureService) private readonly structureService: StructureService,
    @Inject(ResourceLifecycleService) private readonly lifecycle: ResourceLifecycleService,
    @Inject(ResourceQualificationService)
    private readonly qualifications: ResourceQualificationService,
  ) {}

  list(institutionId: string, kind: ResourceKind, filter: ResourceListFilter) {
    return this.repo.findMany(institutionId, kind, filter);
  }

  listPaginated(institutionId: string, kind: ResourceKind, filter: ResourceListFilter) {
    return this.repo.findManyPaginated(institutionId, kind, filter);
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
        message: `${input.facultyId} is used by ${existing.name}`,
      });
    }

    const emailDup = await this.repo.findFacultyByEmail(institutionId, input.email);
    if (emailDup) {
      throw new ConflictException({
        code: 'DUPLICATE_RESOURCE',
        message: `Email ${input.email} is already used by ${emailDup.name}`,
      });
    }

    const qualifiedSubjectIds = await this.qualifications.validateQualifiedSubjectIds(
      institutionId,
      input.qualifiedSubjectIds,
    );

    const { sendInvite: _sendInvite, ...facultyFields } = input;
    const created = await this.repo.insert<FacultyResource>(institutionId, 'faculty', {
      kind: 'faculty',
      ...facultyFields,
      qualifiedSubjectIds,
      loginUserId: input.loginUserId ?? null,
      archivedAt: null,
      createdBy: principal.userId,
    });

    await this.cache.syncAfterWrite(institutionId, 'faculty', created, 0);
    await this.qualifications.syncSubjectEligibilityFromFaculty(
      institutionId,
      created._id,
      [],
      qualifiedSubjectIds,
    );
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'FACULTY_CREATED',
      targetType: 'Faculty',
      targetId: created._id,
      metadata: { qualifiedSubjectIds },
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
    if (created.eligibleFacultyIds.length > 0) {
      await this.qualifications.syncFacultyFromSubjectEligibility(
        institutionId,
        created._id,
        [],
        created.eligibleFacultyIds,
      );
    }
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

  async updateFaculty(
    principal: AuthPrincipal,
    institutionId: string,
    id: string,
    input: UpdateFacultyInput,
  ): Promise<FacultyResource> {
    const current = (await this.getById(institutionId, 'faculty', id)) as FacultyResource;
    const expectedV = input.expectedV ?? current.v;

    if (input.facultyId && input.facultyId !== current.facultyId) {
      const dup = await this.repo.findFacultyByFacultyId(institutionId, input.facultyId);
      if (dup && dup._id !== id) {
        throw new ConflictException({
          code: 'DUPLICATE_RESOURCE',
          message: `${input.facultyId} is used by ${dup.name}`,
        });
      }
    }

    if (input.email && input.email !== current.email) {
      const emailDup = await this.repo.findFacultyByEmail(institutionId, input.email);
      if (emailDup && emailDup._id !== id) {
        throw new ConflictException({
          code: 'DUPLICATE_RESOURCE',
          message: `Email ${input.email} is already used by ${emailDup.name}`,
        });
      }
    }

    let nextQualifiedIds: string[] | undefined;
    if (input.qualifiedSubjectIds) {
      nextQualifiedIds = await this.qualifications.validateQualifiedSubjectIds(
        institutionId,
        input.qualifiedSubjectIds,
        current.qualifiedSubjectIds,
      );
    }

    const { expectedV: _omit, ...patch } = input;
    if (nextQualifiedIds) {
      patch.qualifiedSubjectIds = nextQualifiedIds;
    }
    const updated = await this.repo.updateWithVersion<FacultyResource>(
      institutionId,
      'faculty',
      id,
      expectedV,
      patch,
    );
    if (!updated) {
      throw new ConflictException({
        code: 'STALE_REV',
        message: 'Faculty record was modified concurrently; please reload.',
      });
    }
    await this.cache.syncAfterWrite(institutionId, 'faculty', updated, expectedV);
    if (nextQualifiedIds) {
      await this.qualifications.syncSubjectEligibilityFromFaculty(
        institutionId,
        id,
        current.qualifiedSubjectIds,
        nextQualifiedIds,
      );
    }
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'FACULTY_UPDATED',
      targetType: 'Faculty',
      targetId: id,
    });
    return updated;
  }

  async updateSubject(
    principal: AuthPrincipal,
    institutionId: string,
    id: string,
    input: UpdateSubjectInput,
  ): Promise<SubjectResource> {
    const current = (await this.getById(institutionId, 'subject', id)) as SubjectResource;
    const expectedV = input.expectedV ?? current.v;

    const periodsPerWeek = input.periodsPerWeek ?? current.periodsPerWeek;
    const consecutivePeriods = input.consecutivePeriods ?? current.consecutivePeriods;
    const sessionsPerWeek = input.sessionsPerWeek ?? current.sessionsPerWeek;
    const schedErr = validateSubjectSchedule(periodsPerWeek, consecutivePeriods, sessionsPerWeek);
    if (schedErr) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: schedErr });
    }

    const nextCode = input.code ?? current.code;
    const nextProgram = input.programScope ?? current.programScope;
    const nextSemester = input.semester ?? current.semester;
    if (
      nextCode !== current.code ||
      nextProgram !== current.programScope ||
      nextSemester !== current.semester
    ) {
      const dup = await this.repo.findSubjectByCodeScope(
        institutionId,
        nextCode,
        nextProgram,
        nextSemester,
      );
      if (dup && dup._id !== id) {
        throw new ConflictException({
          code: 'DUPLICATE_RESOURCE',
          message: `Subject code ${nextCode} already exists in ${nextProgram} / ${nextSemester}`,
        });
      }
    }

    if (input.eligibleFacultyIds) {
      for (const facId of input.eligibleFacultyIds) {
        const fac = await this.repo.findById<FacultyResource>(institutionId, 'faculty', facId);
        if (!fac) {
          throw new BadRequestException({
            code: 'VALIDATION_FAILED',
            message: `Eligible faculty ${facId} does not exist`,
          });
        }
      }
    }

    const { expectedV: _omit, ...patch } = input;
    const updated = await this.repo.updateWithVersion<SubjectResource>(
      institutionId,
      'subject',
      id,
      expectedV,
      patch,
    );
    if (!updated) {
      throw new ConflictException({
        code: 'STALE_REV',
        message: 'Subject record was modified concurrently; please reload.',
      });
    }
    await this.cache.syncAfterWrite(institutionId, 'subject', updated, expectedV);
    if (input.eligibleFacultyIds) {
      await this.qualifications.syncFacultyFromSubjectEligibility(
        institutionId,
        id,
        current.eligibleFacultyIds,
        input.eligibleFacultyIds,
      );
    }
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'SUBJECT_UPDATED',
      targetType: 'Subject',
      targetId: id,
    });
    return updated;
  }

  async duplicateSubject(
    principal: AuthPrincipal,
    institutionId: string,
    id: string,
  ): Promise<SubjectResource> {
    const source = (await this.getById(institutionId, 'subject', id)) as SubjectResource;
    let copyCode = `${source.code}-COPY`;
    let suffix = 2;
    while (
      await this.repo.findSubjectByCodeScope(
        institutionId,
        copyCode,
        source.programScope,
        source.semester,
      )
    ) {
      copyCode = `${source.code}-COPY${suffix}`;
      suffix += 1;
    }
    const created = await this.repo.insert<SubjectResource>(institutionId, 'subject', {
      kind: 'subject',
      name: `${source.name} (Copy)`,
      code: copyCode,
      department: source.department,
      programScope: source.programScope,
      yearOfStudy: source.yearOfStudy,
      semester: source.semester,
      type: source.type,
      periodsPerWeek: source.periodsPerWeek,
      consecutivePeriods: source.consecutivePeriods,
      sessionsPerWeek: source.sessionsPerWeek,
      requiredRoomType: source.requiredRoomType,
      requiredEquipment: source.requiredEquipment,
      minCapacity: source.minCapacity,
      electiveGroup: source.electiveGroup,
      eligibleFacultyIds: source.eligibleFacultyIds,
      archivedAt: null,
      createdBy: principal.userId,
    });
    await this.cache.syncAfterWrite(institutionId, 'subject', created, 0);
    if (created.eligibleFacultyIds.length > 0) {
      await this.qualifications.syncFacultyFromSubjectEligibility(
        institutionId,
        created._id,
        [],
        created.eligibleFacultyIds,
      );
    }
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'SUBJECT_DUPLICATED',
      targetType: 'Subject',
      targetId: created._id,
    });
    return created;
  }

  async updateRoom(
    principal: AuthPrincipal,
    institutionId: string,
    id: string,
    input: UpdateRoomInput,
  ): Promise<{ room: RoomResource; warnings: string[] }> {
    const current = (await this.getById(institutionId, 'room', id)) as RoomResource;
    const expectedV = input.expectedV ?? current.v;

    const nextBuilding = input.building ?? current.building;
    const nextNumber = input.number ?? current.number;
    if (nextBuilding !== current.building || nextNumber !== current.number) {
      const dup = await this.repo.findRoomByBuildingNumber(
        institutionId,
        nextBuilding,
        nextNumber,
      );
      if (dup && dup._id !== id) {
        throw new ConflictException({
          code: 'DUPLICATE_RESOURCE',
          message: `Room ${nextNumber} in ${nextBuilding} already exists`,
        });
      }
    }

    const nextFixed =
      input.fixedForSectionId !== undefined ? input.fixedForSectionId : current.fixedForSectionId;
    let sectionStrength: number | undefined;
    let sectionName: string | undefined;
    if (nextFixed) {
      if (nextFixed !== current.fixedForSectionId) {
        const existingFixed = await this.repo.findRoomByFixedSection(institutionId, nextFixed);
        if (existingFixed && existingFixed._id !== id) {
          throw new ConflictException({
            code: 'CONFLICT',
            message: `Section already has fixed room ${existingFixed.name}`,
          });
        }
      }
      const structure = await this.structureService.getOrCreate(institutionId);
      const secNode = structure.nodes.find((n) => n.id === nextFixed);
      sectionStrength = secNode?.strength;
      sectionName = secNode?.name;
    }

    const check = validateRoomDomainRules({
      type: input.type ?? current.type,
      capacity: input.capacity ?? current.capacity,
      fixedForSectionId: nextFixed,
      sectionStrength,
      roomName: input.name ?? current.name,
      sectionName,
    });
    if (check.error) {
      throw new BadRequestException({
        code: 'FACULTY_ROOM_TEACHING_FORBIDDEN',
        message: check.error,
      });
    }

    const { expectedV: _omit, ...patch } = input;
    const updated = await this.repo.updateWithVersion<RoomResource>(
      institutionId,
      'room',
      id,
      expectedV,
      patch,
    );
    if (!updated) {
      throw new ConflictException({
        code: 'STALE_REV',
        message: 'Room record was modified concurrently; please reload.',
      });
    }
    await this.cache.syncAfterWrite(institutionId, 'room', updated, expectedV);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'ROOM_UPDATED',
      targetType: 'Room',
      targetId: id,
    });
    return { room: updated, warnings: check.warnings };
  }

  listChanges(institutionId: string) {
    return this.repo.listProjectChangeNotices(institutionId);
  }

  async decideChange(
    principal: AuthPrincipal,
    institutionId: string,
    projectId: string,
    decision: 'keep' | 'update',
  ) {
    const ok = await this.repo.decideProjectChangeNotice(institutionId, projectId, decision);
    if (!ok) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Project not found' });
    }
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'RESOURCE_CHANGE_DECIDED',
      targetType: 'Project',
      targetId: projectId,
    });
    return { projectId, decision };
  }
}
