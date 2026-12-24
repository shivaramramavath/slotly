import { Inject, Injectable } from '@nestjs/common';
import { sanitizeCsvCell, type ExportResourcesInput } from '@slotly/contracts';
import type {
  AnyResource,
  FacultyResource,
  RoomResource,
  SubjectResource,
} from '../../../domain/entities.js';
import { RESOURCES_TOKENS, type IResourceRepository } from '../../interfaces/resources.ports.js';

export interface ExportFormatter {
  format(items: AnyResource[], subjectCodeById?: Map<string, string>): string;
}

class FacultyCsvFormatter implements ExportFormatter {
  format(items: AnyResource[], subjectCodeById?: Map<string, string>): string {
    const header = 'Faculty ID,Name,Email,Department,Designation,Max periods,Qualified subjects';
    const lines = (items as FacultyResource[]).map((f) => {
      const codes = (f.qualifiedSubjectIds ?? [])
        .map((id) => subjectCodeById?.get(id) ?? id)
        .join(';');
      return [
        f.facultyId,
        f.name,
        f.email,
        f.department,
        f.designation,
        f.workload.maxPeriods,
        codes,
      ]
        .map(sanitizeCsvCell)
        .join(',');
    });
    return [header, ...lines].join('\n');
  }
}

class SubjectCsvFormatter implements ExportFormatter {
  format(items: AnyResource[]): string {
    const header = 'Code,Name,Department,Type,Periods per week,Consecutive';
    const lines = (items as SubjectResource[]).map((s) =>
      [s.code, s.name, s.department, s.type, s.periodsPerWeek, s.consecutivePeriods]
        .map(sanitizeCsvCell)
        .join(','),
    );
    return [header, ...lines].join('\n');
  }
}

class RoomCsvFormatter implements ExportFormatter {
  format(items: AnyResource[]): string {
    const header = 'Name,Number,Building,Floor,Type,Capacity,Owner';
    const lines = (items as RoomResource[]).map((r) =>
      [r.name, r.number, r.building, r.floor, r.type, r.capacity, r.ownerDepartment]
        .map(sanitizeCsvCell)
        .join(','),
    );
    return [header, ...lines].join('\n');
  }
}

const FORMATTERS: Record<ExportResourcesInput['kind'], ExportFormatter> = {
  faculty: new FacultyCsvFormatter(),
  subject: new SubjectCsvFormatter(),
  room: new RoomCsvFormatter(),
};

@Injectable()
export class ResourceExportService {
  constructor(
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly repo: IResourceRepository,
  ) {}

  async exportCsv(institutionId: string, input: ExportResourcesInput): Promise<string> {
    const items = await this.repo.findMany(institutionId, input.kind, {
      department: input.department,
      includeArchived: input.status === 'archived',
    });
    let subjectCodeById: Map<string, string> | undefined;
    if (input.kind === 'faculty') {
      const subjects = await this.repo.findMany<SubjectResource>(institutionId, 'subject', {
        includeArchived: true,
      });
      subjectCodeById = new Map(subjects.map((s) => [s._id, s.code]));
    }
    return FORMATTERS[input.kind].format(items, subjectCodeById);
  }
}
