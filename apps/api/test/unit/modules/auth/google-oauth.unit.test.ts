import { describe, expect, it } from 'vitest';
import { SignUpRequestSchema } from '@slotly/contracts';
import { isSafeRelativeRedirect } from '../../../../src/modules/auth/application/use-cases/google-oauth/google-oauth.service.js';
import { assertStrongPassword } from '../../../../src/modules/auth/domain/password-policy.js';

describe('auth security policies', () => {
  it('validates relative redirects and blocks open redirects', () => {
    expect(isSafeRelativeRedirect('/dashboard')).toBe('/dashboard');
    expect(isSafeRelativeRedirect('/settings/security')).toBe('/settings/security');
    expect(isSafeRelativeRedirect('https://evil.com')).toBe('/dashboard');
    expect(isSafeRelativeRedirect('//evil.com')).toBe('/dashboard');
    expect(isSafeRelativeRedirect('/\\evil.com')).toBe('/dashboard');
  });

  it('rejects weak or common passwords', () => {
    expect(() => assertStrongPassword('short1')).toThrow();
    expect(() => assertStrongPassword('password123')).toThrow();
    expect(() => assertStrongPassword('SlotlyStrong99!')).not.toThrow();
  });

  it('rejects any role field in SignUpRequestSchema (.strict)', () => {
    const res = SignUpRequestSchema.safeParse({
      fullName: 'Test User',
      institutionName: 'Test Institute',
      email: 'test@institute.edu',
      password: 'SlotlyStrong99!',
      acceptTerms: true,
      role: 'SUPER_ADMIN',
    });
    expect(res.success).toBe(false);
  });
});
