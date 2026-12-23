import { describe, expect, it } from 'vitest';
import { EmailTemplateParamsSchemas } from '@slotly/contracts';
import { AbilityFactory } from '../../../../src/modules/auth/domain/ability.factory.js';
import type { AuthPrincipal } from '../../../../src/modules/auth/domain/entities.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from '../../../../src/modules/auth/auth.tokens.js';

describe('Phase 1 unit tests: abilities, tokens, and Brevo schemas', () => {
  const factory = new AbilityFactory();

  it('denies Super Admin all timetable, resource, project, blueprint, and people abilities', () => {
    const superAdmin: AuthPrincipal = {
      userId: 'u_sa',
      email: 'sa@slotly.app',
      platformRole: 'SUPER_ADMIN',
      institutionId: null,
      role: 'SUPER_ADMIN',
      permVersion: 1,
      sessionId: 's1',
      accountStatus: 'ACTIVE',
      emailVerified: true,
    };

    const ability = factory.createForPrincipal(superAdmin);
    expect(ability.can('read', 'PlatformOverview')).toBe(true);
    expect(ability.can('read', 'PlatformUsage')).toBe(true);
    expect(ability.can('update', 'Institution')).toBe(true);

    expect(ability.can('read', 'Timetable')).toBe(false);
    expect(ability.can('manage', 'Timetable')).toBe(false);
    expect(ability.can('read', 'PublishedTimetable')).toBe(false);
    expect(ability.can('read', 'Project')).toBe(false);
    expect(ability.can('read', 'Blueprint')).toBe(false);
    expect(ability.can('read', 'Resource')).toBe(false);
    expect(ability.can('read', 'People')).toBe(false);
  });

  it('grants Designer institution abilities and scopes Faculty/Student/Viewer', () => {
    const designer = factory.createForPrincipal({
      userId: 'u_d',
      email: 'd@inst.edu',
      platformRole: null,
      institutionId: 'inst_1',
      role: 'DESIGNER',
      permVersion: 1,
      sessionId: 's2',
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });
    expect(designer.can('manage', 'Timetable')).toBe(true);
    expect(designer.can('manage', 'People')).toBe(true);

    const student = factory.createForPrincipal({
      userId: 'u_s',
      email: 's@inst.edu',
      platformRole: null,
      institutionId: 'inst_1',
      role: 'STUDENT',
      permVersion: 1,
      sessionId: 's3',
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });
    expect(student.can('read', 'PublishedTimetable')).toBe(true);
    expect(student.can('read', 'Subject')).toBe(true);
    expect(student.can('read', 'Resource')).toBe(false);
    expect(student.can('manage', 'Timetable')).toBe(false);

    const viewer = factory.createForPrincipal({
      userId: 'u_v',
      email: 'v@inst.edu',
      platformRole: null,
      institutionId: 'inst_1',
      role: 'VIEWER',
      permVersion: 1,
      sessionId: 's4',
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });
    expect(viewer.can('read', 'PublishedTimetable')).toBe(true);
    expect(viewer.can('export', 'PublishedTimetable')).toBe(true);
    expect(viewer.can('read', 'Project')).toBe(false);
  });

  it('hashes tokens with SHA-256, passwords with argon2id, and signs/verifies JWTs', async () => {
    const raw = generateOpaqueToken(32);
    const hashed = hashToken(raw);
    expect(hashed).toHaveLength(64);
    expect(hashed).not.toBe(raw);

    const pwHash = await hashPassword('SlotlyPass123');
    expect(pwHash).toContain('$argon2id$');
    expect(await verifyPassword(pwHash, 'SlotlyPass123')).toBe(true);
    expect(await verifyPassword(pwHash, 'WrongPass1')).toBe(false);

    const jwt = await signAccessToken(
      {
        sub: 'u_1',
        email: 'a@b.edu',
        sid: 's_1',
        inst: 'inst_1',
        role: 'DESIGNER',
        prole: null,
        pv: 1,
      },
      'test-secret-minimum-32-characters-long',
    );
    const decoded = await verifyAccessToken(jwt, 'test-secret-minimum-32-characters-long');
    expect(decoded.sub).toBe('u_1');
    expect(decoded.role).toBe('DESIGNER');
  });

  it('validates typed Brevo template params', () => {
    const parsed = EmailTemplateParamsSchemas.verifyEmail.parse({
      fullName: 'Priya R.',
      verifyUrl: 'http://localhost:3000/verify-email?token=abc',
      expiresHours: 24,
    });
    expect(parsed.expiresHours).toBe(24);
  });
});
