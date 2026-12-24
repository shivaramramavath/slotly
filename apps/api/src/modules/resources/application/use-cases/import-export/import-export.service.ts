import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ExecuteImportInput,
  ExportResourcesInput,
  StageCsvImportInput,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { parseCsvText } from '../../../domain/csv-parser.js';
import { ROW_VALIDATOR_REGISTRY } from '../../../domain/import-row-validator.strategy.js';
import type {
  FacultyResource,
  ImportRowEntity,
  RoomResource,
  SubjectResource,
} from '../../../domain/entities.js';
import {
  RESOURCES_TOKENS,
  type IImportRepository,
  type IResourceRepository,
} from '../../interfaces/resources.ports.js';
import { ResourceExportService } from '../resource-export/resource-export.service.js';

@Injectable()
export class ImportExportService {
  constructor(
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly repo: IResourceRepository,
    @Inject(RESOURCES_TOKENS.IMPORT_REPO) private readonly imports: IImportRepository,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(ResourceExportService) private readonly exporter: ResourceExportService,
  ) {}

  async stageCsv(
    principal: AuthPrincipal,
    institutionId: string,
    input: StageCsvImportInput,
  ) {
    const parsed = parseCsvText(input.csvText);
    const existingFac =
      input.kind === 'faculty'
        ? await this.repo.findMany<FacultyResource>(institutionId, 'faculty', {
            includeArchived: true,
          })
        : [];
    const existingSubjects = await this.repo.findMany<SubjectResource>(institutionId, 'subject', {
      includeArchived: true,
    });
    const existingRooms =
      input.kind === 'room'
        ? await this.repo.findMany<RoomResource>(institutionId, 'room', {
            includeArchived: true,
          })
        : [];

    const seenFacIds = new Set(existingFac.map((f) => f.facultyId.toLowerCase()));
    const seenSubCodes = new Set(existingSubjects.map((s) => s.code.toLowerCase()));
    const seenRooms = new Set(
      existingRooms.map((r) => `${r.building.toLowerCase()}::${r.number.toLowerCase()}`),
    );

    const stagedRows: Array<
      Omit<ImportRowEntity, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>
    > = [];

    let ready = 0;
    let warning = 0;
    let error = 0;
    let duplicate = 0;

    const ctx = { seenFacIds, seenSubCodes, seenRooms };
    const validator = ROW_VALIDATOR_REGISTRY[input.kind];

    parsed.rows.forEach((raw, idx) => {
      const { status, messages } = validator.validate(raw, ctx);

      if (status === 'ready') ready += 1;
      else if (status === 'warning') warning += 1;
      else if (status === 'error') error += 1;
      else duplicate += 1;

      stagedRows.push({
        importId: '',
        rowNumber: idx + 1,
        raw,
        status,
        messages,
      });
    });

    const job = await this.imports.createJob(institutionId, {
      kind: input.kind,
      mode: input.mode,
      fileName: input.fileName,
      headers: parsed.headers,
      status: 'STAGED',
      counts: {
        total: stagedRows.length,
        ready,
        warning,
        error,
        duplicate,
        imported: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
      },
      createdBy: principal.userId,
    });

    await this.imports.insertRows(
      institutionId,
      stagedRows.map((r) => ({ ...r, importId: job._id })),
    );

    return { job, rows: stagedRows.slice(0, 50) };
  }

  async getPreview(institutionId: string, importId: string) {
    const job = await this.imports.findJob(institutionId, importId);
    if (!job) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Import job not found' });
    const rows = await this.imports.findRows(institutionId, importId);
    return { job, rows };
  }

  async executeImport(
    principal: AuthPrincipal,
    institutionId: string,
    input: ExecuteImportInput,
  ) {
    const job = await this.imports.findJob(institutionId, input.importId);
    if (!job) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Import job not found' });

    // Idempotent by import ID
    if (job.status === 'COMPLETED') {
      return { job, errorReportCsv: '' };
    }

    const rows = await this.imports.findRows(institutionId, input.importId);
    let imported = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    const errorLines: string[] = ['rowNumber,status,messages'];

    for (const row of rows) {
      const merged = {
        ...row.raw,
        ...(input.rowOverrides?.[String(row.rowNumber)] ?? {}),
      };

      if (row.status === 'error') {
        failed += 1;
        errorLines.push(`${row.rowNumber},failed,"${row.messages.join('; ')}"`);
        continue;
      }

      if (row.status === 'duplicate' && job.mode === 'add_new_only') {
        skipped += 1;
        errorLines.push(`${row.rowNumber},skipped,"${row.messages.join('; ')}"`);
        continue;
      }

      if (job.kind === 'faculty') {
        const facId = (merged['Faculty ID'] ?? merged['facultyId'] ?? '').trim();
        const existing = await this.repo.findFacultyByFacultyId(institutionId, facId);
        if (existing) {
          if (job.mode === 'add_and_update') {
            await this.repo.updateWithVersion<FacultyResource>(
              institutionId,
              'faculty',
              existing._id,
              existing.v,
              {
                name: (merged['Name'] ?? merged['name'] ?? existing.name).trim(),
                department: (merged['Department'] ?? merged['department'] ?? existing.department).trim(),
              },
            );
            updated += 1;
          } else {
            skipped += 1;
          }
        } else {
          await this.repo.insert<FacultyResource>(institutionId, 'faculty', {
            kind: 'faculty',
            facultyId: facId,
            name: (merged['Name'] ?? merged['name'] ?? '').trim(),
            email: (merged['Email'] ?? merged['email'] ?? '').trim().toLowerCase(),
            phone: (merged['Phone'] ?? merged['phone'] ?? '').trim() || undefined,
            department: (merged['Department'] ?? merged['department'] ?? '').trim(),
            designation: (merged['Designation'] ?? merged['designation'] ?? 'Assistant Professor').trim(),
            qualifiedSubjectIds: [],
            workload: {
              minPeriods: Number(merged['Min periods'] ?? 10) || 10,
              maxPeriods: Number(merged['Max periods'] ?? 20) || 20,
            },
            unavailableCells: [],
            loginUserId: null,
            archivedAt: null,
            createdBy: principal.userId,
          });
          imported += 1;
        }
      } else if (job.kind === 'subject') {
        await this.repo.insert<SubjectResource>(institutionId, 'subject', {
          kind: 'subject',
          name: (merged['Name'] ?? merged['name'] ?? '').trim(),
          code: (merged['Code'] ?? merged['code'] ?? '').trim(),
          department: (merged['Department'] ?? merged['department'] ?? '').trim(),
          programScope: 'All',
          yearOfStudy: 'All',
          semester: 'All',
          type: 'theory',
          periodsPerWeek: Number(merged['Periods per week'] ?? 3) || 3,
          consecutivePeriods: 1,
          sessionsPerWeek: Number(merged['Periods per week'] ?? 3) || 3,
          requiredRoomType: 'classroom',
          requiredEquipment: [],
          eligibleFacultyIds: [],
          archivedAt: null,
          createdBy: principal.userId,
        });
        imported += 1;
      } else {
        await this.repo.insert<RoomResource>(institutionId, 'room', {
          kind: 'room',
          name: (merged['Name'] ?? merged['name'] ?? '').trim(),
          number: (merged['Number'] ?? merged['number'] ?? '').trim(),
          building: (merged['Building'] ?? merged['building'] ?? 'Main').trim(),
          floor: (merged['Floor'] ?? merged['floor'] ?? 'G').trim(),
          capacity: Number(merged['Capacity'] ?? 60) || 60,
          ownerDepartment: (merged['Owner'] ?? merged['owner'] ?? 'Shared').trim(),
          type: 'classroom',
          equipment: [],
          unavailableCells: [],
          fixedForSectionId: null,
          fixedForTerm: null,
          archivedAt: null,
          createdBy: principal.userId,
        });
        imported += 1;
      }
    }

    const nextCounts = {
      ...job.counts,
      imported,
      updated,
      skipped,
      failed,
    };
    await this.imports.updateJob(institutionId, job._id, {
      status: 'COMPLETED',
      counts: nextCounts,
    });

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'RESOURCES_IMPORTED',
      targetType: job.kind,
      targetId: job._id,
      metadata: nextCounts,
    });

    return {
      job: { ...job, status: 'COMPLETED', counts: nextCounts },
      errorReportCsv: errorLines.join('\n'),
    };
  }

  exportCsv(institutionId: string, input: ExportResourcesInput): Promise<string> {
    return this.exporter.exportCsv(institutionId, input);
  }
}
