import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.cwd(), 'apps/api/package.json'));
const { MongoClient } = require('mongodb');
const { ulid } = require('ulid');
const argon2 = require('argon2');

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/slotly_dev?replicaSet=rs0';

async function seed() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  const db = client.db();
  const now = new Date();
  const passwordHash = await argon2.hash('SlotlyDemo!2026');

  // 1. Aditya Institute + Aditya School
  const existingInst = await db
    .collection('institutions')
    .findOne({ slug: 'aditya-institute' });

  const instId = existingInst?._id ?? ulid();
  if (!existingInst) {
    await db.collection('institutions').insertMany([
      {
        _id: instId,
        name: 'Aditya Institute',
        slug: 'aditya-institute',
        status: 'ACTIVE',
        timezone: 'Asia/Kolkata',
        plan: 'PRO',
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: ulid(),
        name: 'Aditya School',
        slug: 'aditya-school',
        status: 'ACTIVE',
        timezone: 'Asia/Kolkata',
        plan: 'TRIAL',
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);
  }

  // 2. Demo Users (Designer Priya R., Faculty Dr. Rao, Student Meena, Viewer, Super Admin)
  const demoUsers = [
    { email: 'priya@aditya.edu', fullName: 'Priya R.', role: 'DESIGNER', platformRole: null },
    { email: 'rao@aditya.edu', fullName: 'Dr. Anand Rao', role: 'FACULTY', platformRole: null },
    { email: 'meena@aditya.edu', fullName: 'Meena S.', role: 'STUDENT', platformRole: null },
    { email: 'viewer@aditya.edu', fullName: 'Suresh B.', role: 'VIEWER', platformRole: null },
    { email: 'ops@slotly.app', fullName: 'Slotly Ops', role: null, platformRole: 'SUPER_ADMIN' },
  ];

  const userIds = {};
  for (const u of demoUsers) {
    const existing = await db.collection('users').findOne({ email: u.email });
    const uid = existing?._id ?? ulid();
    userIds[u.email] = uid;
    if (!existing) {
      await db.collection('users').insertOne({
        _id: uid,
        email: u.email,
        fullName: u.fullName,
        passwordHash,
        accountStatus: 'ACTIVE',
        emailVerifiedAt: now,
        platformRole: u.platformRole,
        mfaEnabled: false,
        mfaSecretEnc: null,
        twoFactor: { enabled: false },
        permVersion: 1,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }
    if (u.role) {
      const mem = await db
        .collection('memberships')
        .findOne({ institutionId: instId, userId: uid });
      if (!mem) {
        await db.collection('memberships').insertOne({
          _id: ulid(),
          institutionId: instId,
          userId: uid,
          role: u.role,
          status: 'ACTIVE',
          scope: u.role === 'STUDENT' ? { sectionIds: ['sec_csea'] } : {},
          v: 1,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  // 3. Resources (Subjects, Faculty, Rooms matching PDF)
  const subCount = await db
    .collection('resources_subjects')
    .countDocuments({ institutionId: instId });
  if (subCount === 0) {
    const subDbmsId = ulid();
    const subOsId = ulid();
    const subJavaId = ulid();
    const subLabId = ulid();
    await db.collection('resources_subjects').insertMany([
      {
        _id: subDbmsId,
        institutionId: instId,
        kind: 'subject',
        code: 'CS501',
        name: 'DBMS',
        credits: 4,
        periodsPerWeek: 4,
        sessionsPerWeek: 4,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        eligibleFacultyIds: [],
        archivedAt: null,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: subOsId,
        institutionId: instId,
        kind: 'subject',
        code: 'CS502',
        name: 'Operating Systems',
        credits: 4,
        periodsPerWeek: 4,
        sessionsPerWeek: 4,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        eligibleFacultyIds: [],
        archivedAt: null,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: subJavaId,
        institutionId: instId,
        kind: 'subject',
        code: 'CS503',
        name: 'Java',
        credits: 3,
        periodsPerWeek: 3,
        sessionsPerWeek: 3,
        consecutivePeriods: 1,
        requiredRoomType: 'CLASSROOM',
        requiredEquipment: [],
        eligibleFacultyIds: [],
        archivedAt: null,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: subLabId,
        institutionId: instId,
        kind: 'subject',
        code: 'CS504L',
        name: 'DBMS Lab',
        credits: 2,
        periodsPerWeek: 2,
        sessionsPerWeek: 1,
        consecutivePeriods: 2,
        requiredRoomType: 'LAB',
        requiredEquipment: ['computers'],
        eligibleFacultyIds: [],
        archivedAt: null,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db.collection('resources_faculty').insertMany([
      {
        _id: ulid(),
        institutionId: instId,
        kind: 'faculty',
        facultyId: 'FAC-001',
        name: 'Dr. Anand Rao',
        department: 'CSE',
        qualifiedSubjectIds: [subDbmsId, subOsId],
        workload: { minPeriods: 8, maxPeriods: 20 },
        unavailableCells: [{ day: 'Wed', slotId: 'P1' }],
        loginUserId: userIds['rao@aditya.edu'],
        archivedAt: null,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: ulid(),
        institutionId: instId,
        kind: 'faculty',
        facultyId: 'FAC-002',
        name: 'Ms. Devi Priya',
        department: 'CSE',
        qualifiedSubjectIds: [subJavaId, subLabId],
        workload: { minPeriods: 6, maxPeriods: 18 },
        unavailableCells: [],
        archivedAt: null,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db.collection('resources_rooms').insertMany([
      {
        _id: ulid(),
        institutionId: instId,
        kind: 'room',
        name: 'Room 101',
        number: '101',
        building: 'Block A',
        type: 'CLASSROOM',
        capacity: 60,
        equipment: ['projector'],
        unavailableCells: [],
        archivedAt: null,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: ulid(),
        institutionId: instId,
        kind: 'room',
        name: 'Computer Lab 1',
        number: 'CLAB-1',
        building: 'Block B',
        type: 'LAB',
        capacity: 70,
        equipment: ['computers'],
        unavailableCells: [],
        archivedAt: null,
        v: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);
  }

  console.log('[seed:demo] Seeded Aditya Institute & Aditya School successfully.');
  await client.close();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
