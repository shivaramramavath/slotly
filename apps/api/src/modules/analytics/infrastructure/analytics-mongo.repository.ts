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
        .collection<{ _id: string; name: string; workload?: { maxPeriods?: number } }>('resources_faculty')
        .find({ institutionId, deletedAt: null, archivedAt: null })
        .toArray(),
      db
        .collection<{ _id: string; name: string }>('resources_rooms')
        .find({ institutionId, deletedAt: null, archivedAt: null })
        .toArray(),
      db
        .collection<{ _id: string; name: string }>('resources_subjects')
        .find({ institutionId, deletedAt: null, archivedAt: null })
        .toArray(),
      db
        .collection<{
          _id: string;
          name: string;
          term: string;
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
        .collection<{ state?: { sections?: unknown[] } }>('bp_nodes')
        .find({ institutionId })
        .toArray(),
      db
        .collection<{ _id: string; action: string; targetType: string; createdAt: Date }>('audit_log')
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

    return {
      faculty: fac.map((f) => ({
        id: f._id,
        name: f.name,
        maxPeriods: f.workload?.maxPeriods ?? 20,
      })),
      rooms: rooms.map((r) => ({ id: r._id, name: r.name })),
      subjects: subs.map((s) => ({ id: s._id, name: s.name })),
      sectionsCount,
      projects: projects.map((p) => ({
        _id: p._id,
        name: p.name,
        term: p.term,
        status: p.status,
        readinessPercent: p.readinessPercent ?? 0,
        blueprintId: p.blueprintId,
        updatedAt: p.updatedAt,
      })),
      latestCells: targetVersion?.cells ?? [],
      publishedVersions,
      recentAudit: audits.map((a) => ({
        id: a._id,
        action: a.action,
        targetType: a.targetType,
        createdAt: a.createdAt,
      })),
    };
  }
}
