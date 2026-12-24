import { Inject, Injectable } from '@nestjs/common';
import { evaluateBlueprint } from '@slotly/validation';
import { DomainNotFoundError } from '../../../../../shared/domain/exceptions/domain.error.js';
import { PROJECTS_TOKENS, type IProjectsRepository } from '../../../../projects/index.js';
import { proposeFacultyAssignments } from '../../../domain/auto-assign.service.js';
import { BLUEPRINT_TOKENS, type IBlueprintRepository } from '../../interfaces/blueprint.ports.js';

@Injectable()
export class BlueprintAssistService {
  constructor(
    @Inject(BLUEPRINT_TOKENS.BLUEPRINT_REPO) private readonly repo: IBlueprintRepository,
    @Inject(PROJECTS_TOKENS.PROJECTS_REPO) private readonly projects: IProjectsRepository,
  ) {}

  async validateBlueprint(institutionId: string, blueprintId: string) {
    const meta = await this.repo.getMeta(institutionId, blueprintId);
    const state = await this.repo.getState(institutionId, blueprintId);
    if (!meta || !state) {
      throw new DomainNotFoundError('Blueprint not found');
    }
    const snapshot = await this.projects.findLatestSnapshot(institutionId, meta.projectId);
    if (!snapshot) {
      throw new DomainNotFoundError('Snapshot not found');
    }

    const report = evaluateBlueprint(snapshot.resources, state);
    const run = await this.repo.saveValidationRun(institutionId, blueprintId, meta.rev, report);

    await this.projects.updateProject(institutionId, meta.projectId, {
      readinessPercent: report.readinessPercent,
      status: report.valid ? 'READY_TO_PUBLISH' : 'IN_PROGRESS',
    });

    return run;
  }

  async autoAssign(institutionId: string, blueprintId: string) {
    const meta = await this.repo.getMeta(institutionId, blueprintId);
    const state = await this.repo.getState(institutionId, blueprintId);
    if (!meta || !state) {
      throw new DomainNotFoundError('Blueprint not found');
    }
    const snapshot = await this.projects.findLatestSnapshot(institutionId, meta.projectId);
    if (!snapshot) {
      throw new DomainNotFoundError('Snapshot not found');
    }
    return {
      proposals: proposeFacultyAssignments(snapshot.resources, state),
    };
  }
}
