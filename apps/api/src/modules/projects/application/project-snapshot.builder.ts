import { Inject, Injectable } from '@nestjs/common';
import type { ValidationSnapshot } from '@slotly/validation';
import type {
  FacultyResource,
  RoomResource,
  SubjectResource,
} from '../../resources/domain/entities.js';
import { RESOURCES_TOKENS, type IResourceRepository } from '../../resources/domain/ports.js';

@Injectable()
export class ProjectSnapshotBuilder {
  constructor(
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly resources: IResourceRepository,
  ) {}

  async buildValidationSnapshot(institutionId: string): Promise<ValidationSnapshot> {
    const [fac, sub, rooms] = await Promise.all([
      this.resources.findMany<FacultyResource>(institutionId, 'faculty', {
        includeArchived: true,
      }),
      this.resources.findMany<SubjectResource>(institutionId, 'subject', {
        includeArchived: true,
      }),
      this.resources.findMany<RoomResource>(institutionId, 'room', {
        includeArchived: true,
      }),
    ]);
    return {
      faculty: fac.map((f) => ({
        id: f._id,
        facultyId: f.facultyId,
        name: f.name,
        department: f.department,
        qualifiedSubjectIds: f.qualifiedSubjectIds,
        maxPeriods: f.workload.maxPeriods,
        unavailableCount: f.unavailableCells.length,
        archived: Boolean(f.archivedAt),
      })),
      subjects: sub.map((s) => ({
        id: s._id,
        code: s.code,
        name: s.name,
        requiredRoomType: s.requiredRoomType,
        requiredEquipment: s.requiredEquipment,
        archived: Boolean(s.archivedAt),
      })),
      rooms: rooms.map((r) => ({
        id: r._id,
        name: r.name,
        type: r.type,
        capacity: r.capacity,
        equipment: r.equipment,
        archived: Boolean(r.archivedAt),
      })),
    };
  }
}
