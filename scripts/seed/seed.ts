import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../apps/api/src/app.module.js';
import { AuthService } from '../../apps/api/src/modules/auth/application/auth.service.js';
import { AUTH_TOKENS, type IUserRepository } from '../../apps/api/src/modules/auth/domain/ports.js';
import { ProjectsService } from '../../apps/api/src/modules/projects/application/projects.service.js';
import { ResourceService } from '../../apps/api/src/modules/resources/application/resource.service.js';
import { collegeProfile, type SeedProfile } from './profiles/college.profile.js';
import { coachingProfile } from './profiles/coaching.profile.js';
import { schoolProfile } from './profiles/school.profile.js';

const PROFILES: Record<string, SeedProfile> = {
  college: collegeProfile,
  school: schoolProfile,
  coaching: coachingProfile,
};

function parseArgs(argv: string[]) {
  let profileKey = 'college';
  let institutionOverride: string | undefined;
  let force = false;

  for (const arg of argv) {
    if (arg.startsWith('--profile=')) profileKey = arg.slice('--profile='.length);
    else if (arg.startsWith('--institution=')) institutionOverride = arg.slice('--institution='.length);
    else if (arg === '--force-i-know') force = true;
  }

  return { profileKey, institutionOverride, force };
}

async function runSeed() {
  const { profileKey, institutionOverride, force } = parseArgs(process.argv.slice(2));
  if (process.env.NODE_ENV === 'production' && !force) {
    console.error('[seed] Refusing to run in NODE_ENV=production without --force-i-know');
    process.exit(1);
  }

  const profile = PROFILES[profileKey];
  if (!profile) {
    console.error(`[seed] Unknown profile "${profileKey}". Expected: college | school | coaching`);
    process.exit(1);
  }

  const institutionName = institutionOverride ?? profile.defaultInstitutionName;
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });

  try {
    const auth = app.get(AuthService);
    const users = app.get<IUserRepository>(AUTH_TOKENS.USER_REPO);
    const resources = app.get(ResourceService);
    const projects = app.get(ProjectsService);

    let existing = await users.findByEmail(profile.designerEmail);
    let institutionId = '';
    let userId = '';

    if (!existing) {
      const signup = await auth.signUp(
        {
          fullName: profile.designerName,
          institutionName,
          email: profile.designerEmail,
          password: 'Password123!',
          acceptTerms: true,
        },
        { ip: '127.0.0.1', userAgent: 'slotly-seed-cli' },
      );
      userId = signup.userId;
      institutionId = signup.institutionId;
      await users.updateFields(userId, { emailVerifiedAt: new Date(), accountStatus: 'ACTIVE' });
    } else {
      userId = existing._id;
      const me = await auth.getMe({
        userId,
        email: existing.email,
        platformRole: existing.platformRole,
        institutionId: null,
        role: 'DESIGNER',
        permVersion: existing.permVersion,
        sessionId: 'seed',
        accountStatus: 'ACTIVE',
        emailVerified: true,
      });
      institutionId = me.memberships[0]?.institutionId ?? '';
    }

    const principal = {
      userId,
      email: profile.designerEmail,
      platformRole: null,
      institutionId,
      role: 'DESIGNER' as const,
      permVersion: 1,
      sessionId: 'seed',
      accountStatus: 'ACTIVE' as const,
      emailVerified: true,
    };

    const subjectIds: string[] = [];
    for (const sub of profile.subjects) {
      const created = await resources.createSubject(principal, institutionId, sub);
      subjectIds.push(created._id);
    }
    for (const fac of profile.buildFaculty(subjectIds)) {
      await resources.createFaculty(principal, institutionId, fac);
    }
    for (const room of profile.rooms) {
      await resources.createRoom(principal, institutionId, room);
    }

    await projects.createProject(institutionId, userId, {
      name: `${institutionName} — Autumn 2026`,
      term: 'Autumn 2026',
      department: profile.department,
      semesterScope: '1st Semester',
    });

    console.log(`[seed] Seeded profile="${profile.key}" institution="${institutionName}" (${institutionId})`);
  } finally {
    await app.close();
  }
}

runSeed().catch((err) => {
  console.error('[seed] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
