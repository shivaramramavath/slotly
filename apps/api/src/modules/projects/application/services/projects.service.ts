import { createHash } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateProjectInput,
  FirstProjectStubInput,
  ProjectListQuery,
  RenameTemplateInput,
  SaveAsTemplateInput,
} from '@slotly/contracts';
import { createEmptyBlueprintState, type BlueprintDocumentState } from '@slotly/ops';
import { ProjectSnapshotBuilder } from '../use-cases/build-snapshot/project-snapshot.builder.js';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { IIdGenerator } from '../../../../shared/application/interfaces/id-generator.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import type { IUnitOfWork } from '../../../../shared/application/interfaces/unit-of-work.port.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import { RESOURCES_TOKENS, type IResourceRepository } from '../../../resources/index.js';
import { StructureService } from '../../../structure/index.js';
import type { IFirstProjectCreator } from '../../../tenancy/index.js';
import { PROJECTS_TOKENS, type IProjectsRepository, type ITemplatesRepository } from '../interfaces/projects.ports.js';

export interface IBlueprintInitializer {
  initializeBlueprint(
    institutionId: string,
    projectId: string,
    blueprintId: string,
    initialState: BlueprintDocumentState,
  ): Promise<void>;
  getBlueprintState(institutionId: string, blueprintId: string): Promise<BlueprintDocumentState>;
}

@Injectable()
export class ProjectsService implements IFirstProjectCreator {
  constructor(
    @Inject(PROJECTS_TOKENS.PROJECTS_REPO) private readonly projects: IProjectsRepository,
    @Inject(PROJECTS_TOKENS.TEMPLATES_REPO) private readonly templates: ITemplatesRepository,
    @Inject(PROJECTS_TOKENS.BLUEPRINT_INITIALIZER)
    private readonly blueprints: IBlueprintInitializer,
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO) private readonly resources: IResourceRepository,
    @Inject(StructureService) private readonly structureService: StructureService,
    @Inject(CORE_TOKENS.UOW) private readonly uow: IUnitOfWork,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.ID_GEN) private readonly idGen: IIdGenerator,
    @Inject(ProjectSnapshotBuilder) private readonly snapshotBuilder: ProjectSnapshotBuilder,
  ) {}

  async createDraftProject(
    institutionId: string,
    actorId: string,
    input: FirstProjectStubInput,
  ): Promise<{ projectId: string; name: string; status: 'DRAFT' }> {
    const project = await this.createProject(institutionId, actorId, {
      name: input.name,
      term: input.term,
      academicYear: '2026–2027',
      department: input.departmentOrScope,
      startFrom: 'structure',
    });
    return { projectId: project._id, name: project.name, status: 'DRAFT' };
  }

  async createProject(
    institutionId: string,
    actorId: string,
    input: CreateProjectInput,
  ) {
    const structure = await this.structureService.getOrCreate(institutionId);
    const snapshotResources = await this.snapshotBuilder.buildValidationSnapshot(institutionId);
    const blueprintId = this.idGen.nextId();

    let initialState = createEmptyBlueprintState();
    const semMatch = input.name.match(/\bsem(?:ester)?\s*(\d+)\b/i);
    const ord = (n: number) => {
      if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
      if (n % 10 === 1) return `${n}st`;
      if (n % 10 === 2) return `${n}nd`;
      if (n % 10 === 3) return `${n}rd`;
      return `${n}th`;
    };
    const inferredSemester = semMatch
      ? `${ord(Number(semMatch[1]))} Semester`
      : '1st Semester';
    initialState.scope = {
      departmentIds: input.department ? [input.department] : [],
      programIds: input.program ? [input.program] : [],
      yearOfStudy: '3rd Year',
      semester: (input as { semester?: string }).semester ?? inferredSemester,
      academicYear: input.academicYear,
      term: input.term,
    };

    if (input.startFrom === 'structure') {
      const sectionNodes = structure.nodes.filter((n) => n.levelKey === 'section');
      initialState.sections = sectionNodes.map((n) => ({
        sectionId: n.id,
        name: n.name,
        strength: n.strength ?? 60,
        previousStrength: n.strength ?? 60,
        fixedRoomId: null,
        batches: [],
      }));
    } else if (input.startFrom === 'template' && input.sourceTemplateId) {
      const tpl = await this.templates.findById(institutionId, input.sourceTemplateId);
      if (tpl) {
        initialState = structuredClone(tpl.blueprintTemplate);
        initialState.rev = 0;
      }
    }

    const snapshotPayload = {
      levels: structure.levels,
      nodes: structure.nodes,
      timetableDefaults: structure.timetableDefaults,
      overrides: input.overrides ?? {},
      resources: snapshotResources,
    };
    const hash = createHash('sha256').update(JSON.stringify(snapshotPayload)).digest('hex');

    const project = await this.uow.runInTransaction(async () => {
      const created = await this.projects.insertProject(institutionId, {
        name: input.name,
        term: input.term,
        academicYear: input.academicYear,
        startDate: input.startDate,
        endDate: input.endDate,
        department: input.department,
        program: input.program,
        startFrom: input.startFrom,
        status: 'DRAFT',
        defaultsVersion: structure.defaultsVersion,
        activeSnapshotVersion: 1,
        readinessPercent: 0,
        blueprintId,
        createdBy: actorId,
      });

      await this.projects.insertSnapshot(institutionId, {
        projectId: created._id,
        snapshotVersion: 1,
        hash,
        chunked: false,
        ...snapshotPayload,
      });

      await this.blueprints.initializeBlueprint(
        institutionId,
        created._id,
        blueprintId,
        initialState,
      );

      await this.audit.record({
        institutionId,
        actorId,
        actorRole: 'DESIGNER',
        action: 'PROJECT_CREATED',
        targetType: 'Project',
        targetId: created._id,
      });

      return created;
    });

    return project;
  }

  async listProjects(institutionId: string, query: ProjectListQuery) {
    const [list, structure] = await Promise.all([
      this.projects.findMany(institutionId, query),
      this.structureService.getOrCreate(institutionId),
    ]);
    return list.map((p) => ({
      ...p,
      defaultsUpdated: p.defaultsVersion < structure.defaultsVersion,
    }));
  }

  async getProject(institutionId: string, projectId: string) {
    const project = await this.projects.findById(institutionId, projectId);
    if (!project) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Project not found' });
    }
    const [snapshot, structure] = await Promise.all([
      this.projects.findLatestSnapshot(institutionId, projectId),
      this.structureService.getOrCreate(institutionId),
    ]);
    return {
      project,
      snapshot,
      defaultsUpdated: project.defaultsVersion < structure.defaultsVersion,
    };
  }

  async applySnapshotUpdate(principal: AuthPrincipal, institutionId: string, projectId: string) {
    const { project } = await this.getProject(institutionId, projectId);
    const structure = await this.structureService.getOrCreate(institutionId);
    const resources = await this.snapshotBuilder.buildValidationSnapshot(institutionId);
    const nextVersion = project.activeSnapshotVersion + 1;
    const payload = {
      levels: structure.levels,
      nodes: structure.nodes,
      timetableDefaults: structure.timetableDefaults,
      overrides: {},
      resources,
    };
    const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');

    const snapshot = await this.projects.insertSnapshot(institutionId, {
      projectId: project._id,
      snapshotVersion: nextVersion,
      hash,
      chunked: false,
      ...payload,
    });

    const updated = await this.projects.updateProject(institutionId, projectId, {
      defaultsVersion: structure.defaultsVersion,
      activeSnapshotVersion: nextVersion,
    });

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'PROJECT_SNAPSHOT_UPDATED',
      targetType: 'Project',
      targetId: projectId,
      metadata: { snapshotVersion: nextVersion },
    });

    return { project: updated, snapshot };
  }

  async renameProject(
    principal: AuthPrincipal,
    institutionId: string,
    projectId: string,
    name: string,
  ) {
    const trimmed = name.trim();
    const updated = await this.projects.updateProject(institutionId, projectId, { name: trimmed });
    if (!updated) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Project not found' });
    }
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'project.renamed',
      targetType: 'Project',
      targetId: projectId,
      metadata: { name: trimmed },
    });
    return updated;
  }

  async duplicateProject(principal: AuthPrincipal, institutionId: string, projectId: string) {
    const { project } = await this.getProject(institutionId, projectId);
    return this.createProject(institutionId, principal.userId, {
      name: `${project.name} (Copy)`,
      term: project.term,
      academicYear: project.academicYear,
      department: project.department,
      program: project.program,
      startFrom: 'structure',
    });
  }

  async archiveProject(principal: AuthPrincipal, institutionId: string, projectId: string) {
    const updated = await this.projects.updateProject(institutionId, projectId, {
      status: 'ARCHIVED',
    });
    if (!updated) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Project not found' });
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'PROJECT_ARCHIVED',
      targetType: 'Project',
      targetId: projectId,
    });
    return updated;
  }

  // Templates
  listTemplates(institutionId: string) {
    return this.templates.findVisible(institutionId);
  }

  async saveAsTemplate(principal: AuthPrincipal, institutionId: string, input: SaveAsTemplateInput) {
    const { project } = await this.getProject(institutionId, input.projectId);
    const bpState = await this.blueprints.getBlueprintState(institutionId, project.blueprintId);
    const stripped = structuredClone(bpState);
    if (!input.includeResourceAssignments) {
      stripped.subjects = stripped.subjects.map((s) => ({
        ...s,
        assignedFacultyId: null,
      }));
      for (const [k, v] of Object.entries(stripped.overrides ?? {})) {
        if (k.startsWith('nodeResources:') && v && typeof v === 'object') {
          stripped.overrides[k] = { ...(v as Record<string, unknown>), roomIds: [] };
        }
      }
    }
    return this.templates.insert(institutionId, {
      name: input.name,
      description: input.description,
      visibility: input.visibility,
      reviewStatus: input.visibility === 'public' ? 'pending_review' : 'none',
      usageCount: 0,
      includeConstraints: input.includeConstraints,
      includeResourceAssignments: input.includeResourceAssignments,
      blueprintTemplate: stripped,
      createdBy: principal.userId,
    });
  }

  renameTemplate(institutionId: string, templateId: string, input: RenameTemplateInput) {
    return this.templates.update(institutionId, templateId, { name: input.name });
  }

  deleteTemplate(institutionId: string, templateId: string) {
    return this.templates.softDelete(institutionId, templateId);
  }
}
