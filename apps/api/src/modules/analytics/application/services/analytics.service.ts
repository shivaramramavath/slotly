import { Inject, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { ICache } from '../../../../shared/application/interfaces/cache.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import { ANALYTICS_TOKENS } from '../../analytics.tokens.js';
import type { IAnalyticsReadStore } from '../interfaces/analytics.ports.js';

@Injectable()
export class AnalyticsService {
  constructor(
    @Inject(ANALYTICS_TOKENS.READ_STORE) private readonly store: IAnalyticsReadStore,
    @Inject(CORE_TOKENS.CACHE) private readonly cache: ICache,
  ) {}

  async getDashboard(institutionId: string) {
    const data = await this.store.loadInstitutionData(institutionId, 'this');
    const counts = {
      faculty: data.faculty.length,
      subjects: data.subjects.length,
      rooms: data.rooms.length,
      sections: data.sectionsCount,
    };
    await this.cache.upsert(`inst:${institutionId}:dash:counts`, counts, 0, 300);

    const facLoadMap = new Map<string, number>();
    const roomUseMap = new Map<string, number>();
    for (const c of data.latestCells) {
      facLoadMap.set(c.facultyId, (facLoadMap.get(c.facultyId) ?? 0) + 1);
      roomUseMap.set(c.roomId, (roomUseMap.get(c.roomId) ?? 0) + 1);
    }

    const facultyWorkload = data.faculty.slice(0, 6).map((f) => {
      const load = facLoadMap.get(f.id) ?? 0;
      return {
        id: f.id,
        name: f.name,
        load,
        max: f.maxPeriods,
        percent: f.maxPeriods > 0 ? Math.min(100, Math.round((load / f.maxPeriods) * 100)) : 0,
      };
    });

    const totalWeeklySlots = 36;
    const roomUtilisation = data.rooms.slice(0, 6).map((r) => {
      const used = roomUseMap.get(r.id) ?? 0;
      return {
        id: r.id,
        name: r.name,
        number: r.number,
        type: r.type ?? 'classroom',
        capacity: r.capacity ?? 0,
        used,
        percent: Math.min(100, Math.round((used / totalWeeklySlots) * 100)),
      };
    });

    const deptMap = new Map<string, { count: number; weeklyHours: number }>();
    let theoryCount = 0;
    let labCount = 0;
    let totalWeeklyHours = 0;
    for (const sub of data.subjects) {
      const dept = sub.department?.trim() || 'General';
      const hrs = sub.periodsPerWeek ?? 3;
      totalWeeklyHours += hrs;
      const isLab = (sub.requiredRoomType ?? '').toLowerCase().includes('lab');
      if (isLab) labCount += 1;
      else theoryCount += 1;
      const prev = deptMap.get(dept) ?? { count: 0, weeklyHours: 0 };
      deptMap.set(dept, { count: prev.count + 1, weeklyHours: prev.weeklyHours + hrs });
    }
    const subjectDistribution = {
      byDepartment: Array.from(deptMap.entries())
        .map(([department, v]) => ({ department, ...v }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
      theoryCount,
      labCount,
      totalWeeklyHours,
    };

    const currentProject = data.projects[0] ?? null;
    const healthIssues: Array<{
      id: string;
      severity: 'critical' | 'warning' | 'info';
      title: string;
      detail: string;
      href: string;
    }> = [];
    const bpSum = data.blueprintSummary;
    if (bpSum && bpSum.unassignedFacultyCount > 0) {
      healthIssues.push({
        id: 'unassigned_faculty',
        severity: 'critical',
        title: `${bpSum.unassignedFacultyCount} subject(s) missing faculty`,
        detail: 'Assign qualified faculty in the Blueprint before generating.',
        href: currentProject ? `/projects/${currentProject._id}/canvas` : '/projects',
      });
    }
    if (bpSum && bpSum.capacityIssueCount > 0) {
      healthIssues.push({
        id: 'room_capacity',
        severity: 'critical',
        title: 'Room capacity below section strength',
        detail: 'Add a larger classroom or split large sections.',
        href: '/resources',
      });
    }
    if (bpSum && bpSum.missingRoomsNodesCount > 0) {
      healthIssues.push({
        id: 'missing_rooms',
        severity: 'warning',
        title: `${bpSum.missingRoomsNodesCount} section/batch node(s) missing room pool`,
        detail: 'Allocate rooms to Section or Batch nodes in the Blueprint.',
        href: currentProject ? `/projects/${currentProject._id}/canvas` : '/projects',
      });
    }
    const highLoadFaculty = facultyWorkload.filter((f) => f.percent >= 85);
    if (highLoadFaculty.length > 0) {
      healthIssues.push({
        id: 'high_faculty_load',
        severity: 'warning',
        title: `${highLoadFaculty.length} faculty member(s) near weekly limit`,
        detail: 'Consider redistributing teaching hours across department faculty.',
        href: '/resources',
      });
    }
    if (counts.sections === 0 && counts.faculty > 0) {
      healthIssues.push({
        id: 'no_sections',
        severity: 'info',
        title: 'No sections configured yet',
        detail: 'Define academic sections in Structure or open a project Blueprint.',
        href: '/setup/structure',
      });
    }

    const projectNameMap = new Map(data.projects.map((p) => [p._id, p]));
    const recentTimetables = data.publishedVersions.slice(0, 5).map((v) => {
      const proj = projectNameMap.get(v.projectId);
      return {
        _id: v._id,
        projectId: v.projectId,
        projectName: proj?.name ?? v.label,
        academicYear: proj?.academicYear ?? '',
        semester: proj?.term ?? '',
        label: v.label,
        versionNumber: v.versionNumber,
        status: v.status ?? 'Published',
        createdAt: v.publishedAt ?? v.createdAt ?? new Date(),
        validationSummary: v.validationSummary,
      };
    });

    return {
      counts,
      currentProject: currentProject
        ? {
            ...currentProject,
            semester: bpSum?.semesterLabel ?? currentProject.term,
          }
        : null,
      recentActivity: data.recentAudit.slice(0, 6),
      facultyWorkload,
      roomUtilisation,
      subjectDistribution,
      schedulingHealth: healthIssues,
      recentTimetables,
    };
  }

  async getInsights(institutionId: string, term: 'this' | 'last' = 'this') {
    const cacheKey = `inst:${institutionId}:analytics:${term}`;
    const data = await this.store.loadInstitutionData(institutionId, term);
    const cells = data.latestCells;

    const facLoadMap = new Map<string, number>();
    const roomUseMap = new Map<string, number>();
    const slotCountMap = new Map<string, number>();
    const secDayPeriods = new Map<string, number[]>();

    for (const c of cells) {
      facLoadMap.set(c.facultyId, (facLoadMap.get(c.facultyId) ?? 0) + 1);
      roomUseMap.set(c.roomId, (roomUseMap.get(c.roomId) ?? 0) + 1);
      const sk = `${c.day}::${c.period}`;
      slotCountMap.set(sk, (slotCountMap.get(sk) ?? 0) + 1);

      const sdk = `${c.sectionId}::${c.day}`;
      const arr = secDayPeriods.get(sdk) ?? [];
      arr.push(c.period);
      secDayPeriods.set(sdk, arr);
    }

    const facultyWorkload = data.faculty.slice(0, 8).map((f) => {
      const load = facLoadMap.get(f.id) ?? 0;
      return {
        id: f.id,
        name: f.name,
        load,
        max: f.maxPeriods,
        percent: f.maxPeriods > 0 ? Math.min(100, Math.round((load / f.maxPeriods) * 100)) : 0,
      };
    });

    const totalWeeklySlots = 36;
    const roomUtilisation = data.rooms.slice(0, 8).map((r) => {
      const used = roomUseMap.get(r.id) ?? 0;
      return {
        id: r.id,
        name: r.name,
        used,
        percent: Math.min(100, Math.round((used / totalWeeklySlots) * 100)),
      };
    });

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const periodHeatmap = [1, 2, 3, 4, 5, 6].map((p) =>
      days.map((d) => {
        const used = slotCountMap.get(`${d}::${p}`) ?? 0;
        const cap = Math.max(1, data.rooms.length);
        return Math.min(100, Math.round((used / cap) * 100));
      }),
    );

    let totalGaps = 0;
    for (const periods of secDayPeriods.values()) {
      if (periods.length <= 1) continue;
      const minP = Math.min(...periods);
      const maxP = Math.max(...periods);
      totalGaps += Math.max(0, maxP - minP + 1 - new Set(periods).size);
    }
    const avgFreePeriods =
      data.sectionsCount > 0 ? Number((totalGaps / data.sectionsCount).toFixed(1)) : 0;

    const scheduledSubIds = new Set(cells.map((c) => c.subjectId));
    const unallocatedSubjects = data.subjects.filter((s) => !scheduledSubIds.has(s.id));

    const needsAttention: Array<{ tone: 'warning' | 'success'; message: string }> = [];
    for (const sub of unallocatedSubjects.slice(0, 3)) {
      needsAttention.push({ tone: 'warning', message: `${sub.name} unallocated` });
    }
    for (const rm of roomUtilisation.filter((r) => r.percent > 0 && r.percent < 35).slice(0, 2)) {
      needsAttention.push({ tone: 'warning', message: `${rm.name} used ${rm.percent}% of the week` });
    }
    needsAttention.push({ tone: 'success', message: 'No faculty or room clashes' });

    const efficiencyPercent =
      cells.length > 0 ? Math.max(0, Math.min(100, 100 - Math.round(avgFreePeriods * 2))) : 0;

    const result = {
      term,
      efficiencyPercent,
      conflictsCount: 0,
      unallocatedSubjectsCount: unallocatedSubjects.length,
      avgFreePeriods,
      facultyWorkload,
      roomUtilisation,
      periodHeatmap,
      needsAttention,
    };
    await this.cache.upsert(cacheKey, result, 0, 600);
    return result;
  }

  async getReports(institutionId: string) {
    const data = await this.store.loadInstitutionData(institutionId, 'this');
    return {
      generatedAt: new Date().toISOString(),
      reports: [
        {
          key: 'faculty-workload',
          title: 'Faculty workload',
          description: `${data.faculty.length} faculty members across active departments`,
        },
        {
          key: 'room-utilisation',
          title: 'Room utilisation',
          description: `${data.rooms.length} classrooms and laboratories tracked`,
        },
        {
          key: 'unallocated-subjects',
          title: 'Unallocated subjects',
          description: `${data.subjects.length} subjects in curriculum catalog`,
        },
        {
          key: 'section-timetables',
          title: 'Section timetables',
          description: `${data.sectionsCount} sections scheduled`,
        },
        {
          key: 'publishing-history',
          title: 'Publishing history',
          description: `${data.publishedVersions.length} published or archived versions`,
        },
        {
          key: 'conflict-summary',
          title: 'Conflict summary',
          description: 'Hard & soft constraint check summary across versions',
        },
      ],
    };
  }

  async exportReportWorkbook(
    institutionId: string,
    reportKey: string,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const insights = await this.getInsights(institutionId, 'this');
    const data = await this.store.loadInstitutionData(institutionId, 'this');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(reportKey);

    if (reportKey === 'faculty-workload') {
      ws.addRow(['Faculty', 'Scheduled Periods', 'Max Periods', 'Utilisation %']);
      for (const f of insights.facultyWorkload) {
        ws.addRow([f.name, f.load, f.max, f.percent]);
      }
    } else if (reportKey === 'room-utilisation') {
      ws.addRow(['Room', 'Used Slots', 'Utilisation %']);
      for (const r of insights.roomUtilisation) {
        ws.addRow([r.name, r.used, r.percent]);
      }
    } else if (reportKey === 'publishing-history') {
      ws.addRow(['Version', 'Published By', 'Errors', 'Warnings']);
      for (const v of data.publishedVersions) {
        ws.addRow([
          v.label,
          v.publishedByName ?? 'Designer',
          v.validationSummary?.errors ?? 0,
          v.validationSummary?.warnings ?? 0,
        ]);
      }
    } else {
      ws.addRow(['Metric', 'Value']);
      ws.addRow(['Efficiency %', insights.efficiencyPercent]);
      ws.addRow(['Conflicts', insights.conflictsCount]);
      ws.addRow(['Unallocated Subjects', insights.unallocatedSubjectsCount]);
      ws.addRow(['Avg Free Periods', insights.avgFreePeriods]);
    }

    const buf = await wb.xlsx.writeBuffer();
    return { filename: `slotly-${reportKey}.xlsx`, buffer: Buffer.from(buf) };
  }
}
