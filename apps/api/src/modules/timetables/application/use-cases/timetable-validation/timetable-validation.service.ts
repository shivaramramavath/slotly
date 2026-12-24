import { Inject, Injectable } from '@nestjs/common';
import { applyTimetableOpsToGrid, type CellCoord } from '@slotly/ops';
import {
  evaluateCandidate,
  evaluateFinal,
  type CandidateConstraintOptions,
} from '@slotly/validation';
import { DomainNotFoundError } from '../../../../../shared/domain/exceptions/domain.error.js';
import { BlueprintService } from '../../../../blueprint/application/services/blueprint.service.js';
import { ConstraintsService } from '../../../../constraints/application/services/constraints.service.js';
import { ProjectsService } from '../../../../projects/application/services/projects.service.js';
import type { TimetableVersionEntity } from '../../../domain/entities.js';

@Injectable()
export class TimetableValidationService {
  constructor(
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(BlueprintService) private readonly blueprint: BlueprintService,
    @Inject(ConstraintsService) private readonly constraints: ConstraintsService,
  ) {}

  async getConstraintOpts(
    institutionId: string,
    projectId: string,
    periodsPerDay: number,
  ): Promise<CandidateConstraintOptions> {
    const cset = await this.constraints.getProjectConstraints(institutionId, projectId);
    const workloadRule = cset.hardRules.find((h) => h.id === 'HARD_FACULTY_WORKLOAD_LIMIT');
    const getLimit = (key: string, fallback: number) =>
      cset.limits.find((l) => l.key === key)?.current ?? fallback;
    return {
      workloadHardLimitEnabled: workloadRule?.enabled ?? true,
      facultyMaxPeriodsPerDay: getLimit('FACULTY_MAX_PERIODS_PER_DAY', 6),
      facultyMaxConsecutive: getLimit('FACULTY_MAX_CONSECUTIVE', 4),
      sectionMaxPeriodsPerDay: getLimit('SECTION_MAX_PERIODS_PER_DAY', periodsPerDay),
      sectionMaxConsecutive: getLimit('SECTION_MAX_CONSECUTIVE', 4),
      labRequiredConsecutive: getLimit('LAB_REQUIRED_CONSECUTIVE', 2),
    };
  }

  async suggestSlots(
    institutionId: string,
    draft: TimetableVersionEntity,
    from: CellCoord,
  ): Promise<Array<{ day: string; period: number; reason: string }>> {
    const { project, snapshot } = await this.projects.getProject(institutionId, draft.projectId);
    const bp = await this.blueprint.getBlueprint(institutionId, project.blueprintId);
    if (!snapshot) return [];
    const days = snapshot.overrides.workingDays ??
      snapshot.timetableDefaults.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const periods =
      snapshot.overrides.periodsPerDay ?? snapshot.timetableDefaults.periodsPerDay ?? 6;
    const opts = await this.getConstraintOpts(institutionId, project._id, periods);

    const suggestions: Array<{ day: string; period: number; reason: string }> = [];
    for (const day of days) {
      for (let period = 1; period <= periods; period++) {
        if (day === from.day && period === from.period) continue;
        const occupied = draft.cells.some(
          (c) => c.sectionId === from.sectionId && c.day === day && c.period === period,
        );
        if (occupied) continue;
        const dryState = applyTimetableOpsToGrid(
          { rev: draft.rev, cells: draft.cells },
          [
            {
              opId: 'dry',
              schemaVersion: 1,
              actorId: 'system',
              type: 'moveCell',
              from,
              to: { sectionId: from.sectionId, day, period },
            },
          ],
        );
        const rep = evaluateCandidate(snapshot.resources, bp.state, dryState.cells, opts);
        if (rep.valid) {
          suggestions.push({
            day,
            period,
            reason: rep.metrics.studentGaps === 0 ? 'both free · 0 gaps' : 'both free',
          });
          if (suggestions.length >= 3) return suggestions;
        }
      }
    }
    return suggestions;
  }

  async finalValidation(institutionId: string, draft: TimetableVersionEntity) {
    const { project, snapshot } = await this.projects.getProject(institutionId, draft.projectId);
    const bp = await this.blueprint.getBlueprint(institutionId, project.blueprintId);
    if (!snapshot) throw new DomainNotFoundError('Project snapshot not found');
    const workingDays = snapshot.overrides.workingDays ??
      snapshot.timetableDefaults.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const periodsPerDay =
      snapshot.overrides.periodsPerDay ?? snapshot.timetableDefaults.periodsPerDay ?? 6;
    const opts = await this.getConstraintOpts(institutionId, project._id, periodsPerDay);

    const report = evaluateFinal(snapshot.resources, bp.state, draft.cells, opts);
    const countByRule = (ruleId: string) =>
      report.issues.filter((i) => i.ruleId === ruleId).length;

    return {
      version: draft,
      valid: report.valid,
      errors: report.hardViolationCount,
      warnings: report.warningCount,
      info: report.infoCount,
      issues: report.issues,
      metrics: report.metrics,
      conflicts: {
        faculty: countByRule('HARD_NO_FACULTY_CONFLICT'),
        room: countByRule('HARD_NO_ROOM_CONFLICT'),
        section: countByRule('HARD_NO_SECTION_CONFLICT'),
        availability:
          countByRule('HARD_FACULTY_AVAILABILITY') + countByRule('HARD_ROOM_AVAILABILITY'),
      },
      summary: {
        workingDays: workingDays.join(' – '),
        periodsPerDay,
        periodDurationMinutes: snapshot.timetableDefaults.periodDuration ?? 50,
        lockedSlots: draft.cells.filter((c) => c.locked).length,
      },
    };
  }
}
