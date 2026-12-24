import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAppModule } from '../../../support/create-test-app.js';
import { FakeSolverAdapter } from '../../../support/solver-fake.adapter.js';
import { AnalyticsService } from '../../../../src/modules/analytics/application/services/analytics.service.js';
import { AUTH_TOKENS, type IInstitutionRepository, type IMembershipRepository, type IUserRepository } from '../../../../src/modules/auth/index.js';
import { NotificationCenterService } from '../../../../src/modules/notifications/application/services/notification-center.service.js';
import { ProjectsService } from '../../../../src/modules/projects/application/services/projects.service.js';
import { AvailabilityRequestsService } from '../../../../src/modules/resources/application/use-cases/availability-requests/availability-requests.service.js';
import { ResourceService } from '../../../../src/modules/resources/application/services/resource.service.js';
import { PlatformService } from '../../../../src/modules/platform/application/services/platform.service.js';
import { MONGO_CLIENT } from '../../../../src/infrastructure/database/database.module.js';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/slotly_test_p8?replicaSet=rs0';
const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';

describe('Phase 8 Integration: Availability Requests, Notifications, Analytics, Platform & Support Grants', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let platform: PlatformService;
  let analytics: AnalyticsService;
  let availability: AvailabilityRequestsService;
  let notifications: NotificationCenterService;
  let resources: ResourceService;
  let projects: ProjectsService;
  let institutions: IInstitutionRepository;
  let memberships: IMembershipRepository;
  let users: IUserRepository;

  const actorId = 'user_p8_designer';
  const facultyUserId = 'user_p8_faculty';
  const studentUserId = 'user_p8_student';
  const superAdminId = 'user_p8_superadmin';
  let instId = '';

  beforeAll(async () => {
    process.env.MONGO_URI = MONGO_URI;
    process.env.REDIS_URL = REDIS_URL;

    app = await NestFactory.create(
      createTestAppModule({ solver: new FakeSolverAdapter() }),
      { logger: false },
    );
    await app.init();

    mongo = app.get(MONGO_CLIENT);
    await mongo.db().dropDatabase();

    platform = app.get(PlatformService);
    analytics = app.get(AnalyticsService);
    availability = app.get(AvailabilityRequestsService);
    notifications = app.get(NotificationCenterService);
    resources = app.get(ResourceService);
    projects = app.get(ProjectsService);
    institutions = app.get(AUTH_TOKENS.INSTITUTION_REPO);
    memberships = app.get(AUTH_TOKENS.MEMBERSHIP_REPO);
    users = app.get(AUTH_TOKENS.USER_REPO);

    const inst = await institutions.insert({
      name: 'Aditya Institute P8',
      slug: 'aditya-p8',
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });
    instId = inst._id;

    await memberships.insert(instId, {
      userId: actorId,
      role: 'DESIGNER',
      status: 'ACTIVE',
      scope: {},
    });
    await memberships.insert(instId, {
      userId: facultyUserId,
      role: 'FACULTY',
      status: 'ACTIVE',
      scope: {},
    });
    await users.insert({
      email: 'student.p8@aditya.edu',
      fullName: 'Meena P8',
      passwordHash: 'hash',
      accountStatus: 'ACTIVE',
      emailVerifiedAt: new Date(),
      platformRole: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      permVersion: 1,
    });
    // Use inserted student userId for membership
    const stuUser = await users.findByEmail('student.p8@aditya.edu');
    await memberships.insert(instId, {
      userId: stuUser!._id,
      role: 'STUDENT',
      status: 'ACTIVE',
      scope: { sectionIds: ['sec_a'] },
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('handles availability change request -> accept -> resource updated + faculty notified', async () => {
    const designerPrincipal = {
      userId: actorId,
      email: 'priya@aditya.edu',
      sessionId: 's1',
      institutionId: instId,
      role: 'DESIGNER' as const,
      platformRole: null,
      accountStatus: 'ACTIVE' as const,
      emailVerified: true,
      permVersion: 1,
    };
    const facultyPrincipal = {
      userId: facultyUserId,
      email: 'rao@aditya.edu',
      sessionId: 's2',
      institutionId: instId,
      role: 'FACULTY' as const,
      platformRole: null,
      accountStatus: 'ACTIVE' as const,
      emailVerified: true,
      permVersion: 1,
    };

    const sub = await resources.createSubject(designerPrincipal, instId, {
      code: 'CS801',
      name: 'AI',
      credits: 4,
      periodsPerWeek: 2,
      sessionsPerWeek: 2,
      consecutivePeriods: 1,
      requiredRoomType: 'CLASSROOM',
      requiredEquipment: [],
      eligibleFacultyIds: [],
    });
    const fac = await resources.createFaculty(designerPrincipal, instId, {
      facultyId: 'FAC-P8-1',
      name: 'Dr. Anand Rao',
      department: 'CSE',
      qualifiedSubjectIds: [sub._id],
      workload: { minPeriods: 2, maxPeriods: 20 },
      unavailableCells: [],
      loginUserId: facultyUserId,
    });

    const req = await availability.submitRequest(facultyPrincipal, instId, {
      unavailableCells: [{ day: 'Wed', period: 1 }],
      reason: 'Department research seminar',
    });
    expect(req.status).toBe('PENDING');

    const decided = await availability.decide(designerPrincipal, instId, req._id, {
      decision: 'ACCEPT',
      reason: 'Approved for next draft',
    });
    expect(decided.status).toBe('ACCEPTED');

    const updatedFac = await resources.getById(instId, 'faculty', fac._id);
    expect(
      (updatedFac as { unavailableCells: Array<{ day: string; slotId: string }> }).unavailableCells,
    ).toEqual([{ day: 'Wed', slotId: 'P1' }]);

    const facNotifs = await notifications.listForUser(instId, facultyUserId, 'unread');
    expect(facNotifs.some((n) => n.type === 'availability.decided')).toBe(true);
    await notifications.markAllRead(instId, facultyUserId);
    expect((await notifications.listForUser(instId, facultyUserId, 'unread')).length).toBe(0);
  });

  it('computes analytics, enforces time-boxed support grants, suspends/reactivates institutions, and anonymises students', async () => {
    await projects.createProject(instId, actorId, {
      name: 'Autumn 2026 P8',
      term: 'Autumn 2026',
      academicYear: '2026-2027',
      startFrom: 'blank',
    });

    const dash = await analytics.getDashboard(instId);
    expect(dash.counts.faculty).toBe(1);
    expect(dash.currentProject?.name).toBe('Autumn 2026 P8');

    const insights = await analytics.getInsights(instId, 'this');
    expect(insights.facultyWorkload.length).toBe(1);
    const { buffer } = await analytics.exportReportWorkbook(instId, 'faculty-workload');
    expect(buffer.subarray(0, 2).toString('utf8')).toBe('PK');

    // Super Admin cannot inspect without an active grant
    await expect(platform.inspectWithGrant(superAdminId, 'missing_grant')).rejects.toThrow(
      /grant not found/i,
    );

    const grant = await platform.grantSupportAccess(instId, actorId, {
      durationHours: 4,
      reason: 'Debug solver timeout',
    });
    const inspected = await platform.inspectWithGrant(superAdminId, grant._id);
    expect(inspected.institution?.name).toBe('Aditya Institute P8');
    expect(inspected.projects.length).toBe(1);

    await platform.revokeSupportAccess(instId, actorId, grant._id);
    await expect(platform.inspectWithGrant(superAdminId, grant._id)).rejects.toThrow(
      /expired or been revoked/i,
    );

    // Suspend & Reactivate institution
    const susp = await platform.changeInstitutionStatus(superAdminId, instId, {
      action: 'SUSPEND',
      reason: 'Billing review',
    });
    expect(susp.status).toBe('SUSPENDED');
    const react = await platform.changeInstitutionStatus(superAdminId, instId, {
      action: 'REACTIVATE',
      reason: 'Resolved',
    });
    expect(react.status).toBe('ACTIVE');

    // Compliance export & student anonymisation
    const comp = await platform.exportCompliance(instId);
    expect(comp.exportedAt).toBeTruthy();

    const stuUser = await users.findByEmail('student.p8@aditya.edu');
    const anon = await platform.anonymiseStudent(instId, actorId, stuUser!._id);
    expect(anon.ok).toBe(true);
    const afterAnon = await users.findById(stuUser!._id);
    expect(afterAnon?.fullName).toBe('Anonymised Student');
    void studentUserId;
  });
});
