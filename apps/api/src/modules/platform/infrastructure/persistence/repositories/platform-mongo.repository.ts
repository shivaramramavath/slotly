import { Inject, Injectable } from '@nestjs/common';
import {
  exportInstitutionCompliance,
  inspectInstitutionReadOnly,
} from './platform-compliance.helper.js';
import type { ReviewTemplateInput } from '@slotly/contracts';
import type { MongoClient } from 'mongodb';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type {
  IPlatformStore,
  SupportAccessGrantEntity,
  SupportCaseEntity,
} from '../../../application/interfaces/platform.ports.js';

@Injectable()
export class PlatformMongoStore implements IPlatformStore {
  constructor(@Inject(MONGO_CLIENT) private readonly mongo: MongoClient) {}

  async getOverviewStats() {
    const db = this.mongo.db();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [institutionsCount, activeUsersCount, generationsToday, failedJobsCount, newest] =
      await Promise.all([
        db.collection('institutions').countDocuments({ deletedAt: null }),
        db.collection('users').countDocuments({ accountStatus: 'ACTIVE', deletedAt: null }),
        db.collection('generation_runs').countDocuments({ startedAt: { $gte: startOfDay } }),
        db.collection('generation_runs').countDocuments({ status: 'Failed' }),
        db
          .collection<{ _id: string; name: string; plan?: string; createdAt: Date }>('institutions')
          .find({ deletedAt: null })
          .sort({ createdAt: -1 })
          .limit(5)
          .toArray(),
      ]);

    return {
      institutionsCount,
      activeUsersCount,
      generationsToday,
      failedJobsCount,
      newestInstitutions: newest.map((i) => ({
        _id: i._id,
        name: i.name,
        plan: i.plan ?? 'PRO',
        createdAt: i.createdAt,
      })),
      weeklyGenerations: [12, 19, 24, 15, generationsToday, 8, 4],
    };
  }

  async listInstitutions(statusFilter?: string, search?: string) {
    const db = this.mongo.db();
    const filter: Record<string, unknown> = { deletedAt: null };
    if (statusFilter && statusFilter !== 'ALL') filter.status = statusFilter;

    const insts = await db
      .collection<{ _id: string; name: string; status: string; plan?: string; createdAt: Date }>(
        'institutions',
      )
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    const result = [];
    for (const inst of insts) {
      if (search && !inst.name.toLowerCase().includes(search.toLowerCase())) continue;
      const [usersCount, designerMem] = await Promise.all([
        db.collection('memberships').countDocuments({ institutionId: inst._id, status: 'ACTIVE' }),
        db
          .collection<{ userId: string }>('memberships')
          .findOne({ institutionId: inst._id, role: 'DESIGNER', status: 'ACTIVE' }),
      ]);
      const designerUser = designerMem
        ? await db
            .collection<{ fullName?: string; email?: string }>('users')
            .findOne({ _id: designerMem.userId as unknown as never })
        : null;
      result.push({
        _id: inst._id,
        name: inst.name,
        status: inst.status,
        plan: inst.plan ?? 'PRO',
        usersCount,
        designerName: designerUser?.fullName ?? designerUser?.email ?? 'Designer',
        createdAt: inst.createdAt,
      });
    }
    return result;
  }

  async updateInstitutionStatus(
    institutionId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
  ): Promise<void> {
    await this.mongo
      .db()
      .collection<{ _id: string } & Record<string, unknown>>('institutions')
      .updateOne({ _id: institutionId }, { $set: { status, updatedAt: new Date() } });
  }

  async listInstitutionUserIds(institutionId: string): Promise<string[]> {
    const mems = await this.mongo
      .db()
      .collection<{ userId: string }>('memberships')
      .find({ institutionId, status: 'ACTIVE' })
      .toArray();
    return mems.map((m) => m.userId);
  }

  async getUsageAndActivity() {
    const db = this.mongo.db();
    const runsCol = db.collection<{
      _id: string;
      runCode: string;
      projectName: string;
      institutionId: string;
      status: string;
      elapsedMs?: number;
      failureDetail?: { reason?: string };
      finishedAt?: Date;
    }>('generation_runs');

    const [queuedCount, failed, recent] = await Promise.all([
      runsCol.countDocuments({ status: { $in: ['Queued', 'Starting', 'Running'] } }),
      runsCol.find({ status: 'Failed' }).sort({ createdAt: -1 }).limit(10).toArray(),
      runsCol.find({}).sort({ createdAt: -1 }).limit(10).toArray(),
    ]);

    const completedWithTime = recent.filter((r) => typeof r.elapsedMs === 'number');
    const avgGenerationMs =
      completedWithTime.length > 0
        ? Math.round(
            completedWithTime.reduce((a, b) => a + (b.elapsedMs ?? 0), 0) /
              completedWithTime.length,
          )
        : 0;

    return {
      queuedCount,
      avgGenerationMs,
      failedJobs: failed.map((f) => ({
        _id: f._id,
        runCode: f.runCode,
        projectName: f.projectName,
        institutionId: f.institutionId,
        reason: f.failureDetail?.reason ?? 'Generation failed',
        finishedAt: f.finishedAt ?? null,
      })),
      recentJobs: recent.map((r) => ({
        _id: r._id,
        runCode: r.runCode,
        projectName: r.projectName,
        status: r.status,
        elapsedMs: r.elapsedMs ?? null,
      })),
    };
  }

  async listPlatformAuditLog(search?: string) {
    const rows = await this.mongo
      .db()
      .collection<{
        _id: string;
        actorId: string;
        actorRole: string;
        action: string;
        targetType: string;
        targetId: string;
        metadata?: Record<string, unknown>;
        createdAt: Date;
      }>('audit_log')
      .find({ institutionId: null })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    if (!search) return rows;
    const q = search.toLowerCase();
    return rows.filter(
      (r) =>
        r.action.toLowerCase().includes(q) ||
        r.targetId.toLowerCase().includes(q) ||
        r.actorId.toLowerCase().includes(q),
    );
  }

  async listTemplates() {
    return this.mongo
      .db()
      .collection<{ _id: string; name: string; visibility: string; reviewStatus: string }>(
        'templates',
      )
      .find({ visibility: 'public', deletedAt: null })
      .toArray();
  }

  async reviewTemplate(templateId: string, input: ReviewTemplateInput): Promise<void> {
    await this.mongo
      .db()
      .collection<{ _id: string } & Record<string, unknown>>('templates')
      .updateOne(
        { _id: templateId },
        {
          $set: {
            reviewStatus: input.decision === 'approved' ? 'approved' : 'none',
            reviewNote: input.reason ?? null,
            updatedAt: new Date(),
          },
        },
      );
  }

  async listSupportCases(): Promise<SupportCaseEntity[]> {
    return this.mongo
      .db()
      .collection<SupportCaseEntity>('support_cases')
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
  }

  async createSupportCase(doc: SupportCaseEntity): Promise<SupportCaseEntity> {
    await this.mongo.db().collection<SupportCaseEntity>('support_cases').insertOne(doc);
    return doc;
  }

  async createSupportGrant(doc: SupportAccessGrantEntity): Promise<SupportAccessGrantEntity> {
    await this.mongo.db().collection<SupportAccessGrantEntity>('support_grants').insertOne(doc);
    return doc;
  }

  async revokeSupportGrant(institutionId: string, grantId: string, now: Date): Promise<void> {
    await this.mongo
      .db()
      .collection<SupportAccessGrantEntity>('support_grants')
      .updateOne({ _id: grantId, institutionId }, { $set: { revokedAt: now } });
  }

  async listSupportGrants(institutionId?: string): Promise<SupportAccessGrantEntity[]> {
    const filter = institutionId ? { institutionId } : {};
    return this.mongo
      .db()
      .collection<SupportAccessGrantEntity>('support_grants')
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
  }

  async findGrantById(grantId: string): Promise<SupportAccessGrantEntity | null> {
    return this.mongo
      .db()
      .collection<SupportAccessGrantEntity>('support_grants')
      .findOne({ _id: grantId });
  }

  inspectInstitutionReadOnly(institutionId: string) {
    return inspectInstitutionReadOnly(this.mongo.db(), institutionId);
  }

  exportInstitutionCompliance(institutionId: string): Promise<Record<string, unknown>> {
    return exportInstitutionCompliance(this.mongo.db(), institutionId);
  }

  async anonymiseStudent(institutionId: string, userId: string): Promise<{ ok: boolean }> {
    const db = this.mongo.db();
    const mem = await db
      .collection('memberships')
      .findOne({ institutionId, userId, role: 'STUDENT' });
    if (!mem) return { ok: false };

    await db
      .collection<{ _id: string } & Record<string, unknown>>('users')
      .updateOne(
        { _id: userId },
        {
          $set: {
            email: `anonymised+${userId}@deleted.slotly.local`,
            fullName: 'Anonymised Student',
            accountStatus: 'DEACTIVATED',
            updatedAt: new Date(),
          },
        },
      );
    await db
      .collection('memberships')
      .updateOne({ institutionId, userId }, { $set: { status: 'DEACTIVATED' } });
    return { ok: true };
  }
}
