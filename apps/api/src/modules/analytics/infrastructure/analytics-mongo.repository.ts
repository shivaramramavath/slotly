import { Inject, Injectable } from '@nestjs/common';
import type { TimetableGridCell } from '@slotly/ops';
import type { MongoClient } from 'mongodb';
import { MONGO_CLIENT } from '../../../shared/presentation/health.controller.js';
import type { AnalyticsSnapshotData, IAnalyticsReadStore } from '../domain/ports.js';

@Injectable()
export class AnalyticsMongoReadStore implements IAnalyticsReadStore {
  constructor(@Inject(MONGO_CLIENT) private readonly mongo: MongoClient) {}

  async loadInstitutionData(
    institutionId: string,
    termFilter: 'this' | 'last' = 'this',
  ): Promise<AnalyticsSnapshotData> {
    const db = this.mongo.db();
    const [fac, rooms, subs, projects, versions, bpNodes, audits] = await Promise.all([
      db
        .collection<{ _id: string; name: string; department?: string; workload?: { maxPeriods?: number } }>('resources_faculty')
        .find({ institutionId, deletedAt: null, archivedAt: null })
        .toArray(),
      db
        .collection<{ _id: string; name: string; number?: string; type?: string; capacity?: number }>('resources_rooms')
        .find({ institutionId, deletedAt: null, archivedAt: null })
        .toArray(),
      db
        .collection<{ _id: string; name: string; department?: string; requiredRoomType?: string; periodsPerWeek?: number }>('resources_subjects')
        .find({ institutionId, deletedAt: null, archivedAt: null })
        .toArray(),
      db
        .collection<{
          _id: string;
          name: string;
          term: string;
          academicYear?: string;
          status: string;
          readinessPercent?: number;
          blueprintId: string;
          updatedAt: Date;
        }>('projects')
        .find({ institutionId, deletedAt: null })
        .sort({ updatedAt: -1 })
        .toArray(),
      db
        .collection<{
          _id: string;
          projectId: string;
          label: string;
          versionNumber: number;
          status: string;
          createdAt?: Date;
          publishedAt?: Date;
          publishedByName?: string;
          validationSummary?: { errors: number; warnings: number };
          cells?: TimetableGridCell[];
        }>('timetable_versions')
        .find({ institutionId, deletedAt: null })
        .sort({ createdAt: -1 })
        .limit(30)
        .toArray(),
      db
        .collection<{
          state?: {
            sections?: Array<{ strength?: number }>;
            subjects?: Array<{ assignedFacultyId?: string | null }>;
            hierarchyNodes?: Array<{ id: string; level: string; strength?: number }>;
            overrides?: Record<string, unknown>;
            scope?: { semester?: string };
          };
        }>('bp_nodes')
        .find({ institutionId })
        .toArray(),
      db
        .collection<{
          _id: string;
          action: string;
          targetType: string;
          actorName?: string;
          targetLabel?: string;
          createdAt: Date;
        }>('audit_log')
        .find({ institutionId })
        .sort({ createdAt: -1 })
        .limit(10)
        .toArray(),
    ]);

    const publishedVersions = versions
      .filter((v) => v.status === 'Published' || v.status === 'Archived')
      .map((v) => ({
        _id: v._id,
        projectId: v.projectId,
        label: v.label,
        versionNumber: v.versionNumber,
        publishedAt: v.publishedAt,
        publishedByName: v.publishedByName,
        validationSummary: v.validationSummary,
        cells: v.cells ?? [],
      }));

    const targetVersion =
      termFilter === 'last'
        ? publishedVersions[1] ?? publishedVersions[0] ?? versions[0]
        : publishedVersions[0] ?? versions[0];

    const sectionsCount = bpNodes.reduce(
      (acc, n) => acc + (Array.isArray(n.state?.sections) ? n.state.sections.length : 0),
      0,
    );

    const activeBpState = bpNodes[0]?.state;
    const unassignedFacultyCount = Array.isArray(activeBpState?.subjects)
      ? activeBpState.subjects.filter((s) => !s.assignedFacultyId).length
      : 0;
    const semAndBatchNodes = Array.isArray(activeBpState?.hierarchyNodes)
      ? activeBpState.hierarchyNodes.filter((n) => n.level === 'semester' || n.level === 'batch')
      : [];
    const overrides = activeBpState?.overrides ?? {};
    const missingRoomsNodesCount =
      semAndBatchNodes.length > 0
        ? semAndBatchNodes.filter((n) => {
            const raw = overrides[`nodeResources:${n.id}`] as { roomIds?: unknown } | undefined;
            return !Array.isArray(raw?.roomIds) || raw.roomIds.length === 0;
          }).length
        : (() => {
            const raw = overrides['nodeResources:sem_default'] as { roomIds?: unknown } | undefined;
            return !Array.isArray(raw?.roomIds) || raw.roomIds.length === 0 ? 1 : 0;
          })();
    const maxSecStrength = Array.isArray(activeBpState?.sections)
      ? activeBpState.sections.reduce((m, s) => Math.max(m, s.strength ?? 0), 0)
      : 0;
    const maxRoomCap = rooms.reduce((m, r) => Math.max(m, r.capacity ?? 0), 0);
    const capacityIssueCount = maxSecStrength > 0 && maxRoomCap > 0 && maxRoomCap < maxSecStrength ? 1 : 0;

    return {
      faculty: fac.map((f) => ({
        id: f._id,
        name: f.name,
        department: f.department,
        maxPeriods: f.workload?.maxPeriods ?? 20,
      })),
      rooms: rooms.map((r) => ({
        id: r._id,
        name: r.name,
        number: r.number,
        type: r.type,
        capacity: r.capacity,
      })),
      subjects: subs.map((s) => ({
        id: s._id,
        name: s.name,
        department: s.department,
        requiredRoomType: s.requiredRoomType,
        periodsPerWeek: s.periodsPerWeek,
      })),
      sectionsCount,
      blueprintSummary: {
        unassignedFacultyCount,
        missingRoomsNodesCount,
        capacityIssueCount,
        semesterLabel: activeBpState?.scope?.semester,
      },
      projects: projects.map((p) => ({
        _id: p._id,
        name: p.name,
        term: p.term,
        academicYear: p.academicYear,
        status: p.status,
        readinessPercent: p.readinessPercent ?? 0,
        blueprintId: p.blueprintId,
        updatedAt: p.updatedAt,
      })),
      latestCells: targetVersion?.cells ?? [],
      publishedVersions: versions.slice(0, 8).map((v) => ({
        _id: v._id,
        projectId: v.projectId,
        label: v.label,
        versionNumber: v.versionNumber,
        status: v.status,
        createdAt: v.createdAt,
        publishedAt: v.publishedAt,
        publishedByName: v.publishedByName,
        validationSummary: v.validationSummary,
        cells: v.cells ?? [],
      })),
      recentAudit: audits.map((a) => ({
        id: a._id,
        action: a.action,
        targetType: a.targetType,
        actorName: a.actorName,
        targetLabel: a.targetLabel,
        createdAt: a.createdAt,
      })),
    };
  }
}
