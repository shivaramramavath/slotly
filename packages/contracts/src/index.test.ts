import { describe, expect, it } from 'vitest';
import {
  ErrorResponseSchema,
  normalizePhoneNumber,
  RoleSchema,
  SocketEventSchema,
  suggestShortCode,
  WizardDraftSaveSchema,
  WizardStep1SubmitSchema,
} from './index.js';

describe('@slotly/contracts', () => {
  it('validates the five exact roles', () => {
    expect(RoleSchema.options).toEqual([
      'SUPER_ADMIN',
      'DESIGNER',
      'FACULTY',
      'STUDENT',
      'VIEWER',
    ]);
  });

  it('validates ErrorResponse format', () => {
    const parsed = ErrorResponseSchema.parse({
      code: 'TENANT_FORBIDDEN',
      message: 'Cross-tenant access denied',
      requestId: 'req_01J...',
    });
    expect(parsed.code).toBe('TENANT_FORBIDDEN');
  });

  it('validates SocketEvent discriminated union', () => {
    const evt = SocketEventSchema.parse({
      channel: 'blueprint',
      eventId: '01J123',
      institutionId: 'inst_1',
      timestamp: new Date().toISOString(),
      projectId: 'proj_1',
      draftId: 'draft_1',
      rev: 3,
      type: 'BP_OPS_APPLIED',
      payload: { opCount: 1 },
    });
    expect(evt.channel).toBe('blueprint');
  });

  it('suggests short codes and normalizes international phones', () => {
    expect(suggestShortCode('Aditya Institute of Technology')).toBe('AIT');
    expect(suggestShortCode('Greenwood')).toBe('GREENW');
    expect(normalizePhoneNumber('098765 43210', '+91')).toBe('+919876543210');
    expect(normalizePhoneNumber('+1 (555) 234-5678', '+91')).toBe('+15552345678');
  });

  it('validates Step 1 submit strictly while allowing partial draft saves', () => {
    expect(
      WizardDraftSaveSchema.safeParse({
        currentStep: 1,
        step1: { name: 'A', shortCode: '', contactEmail: 'not-email' },
      }).success,
    ).toBe(true);

    const invalid = WizardStep1SubmitSchema.safeParse({
      name: 'Aditya Institute',
      shortCode: 'ai!',
      type: 'College',
      address: '',
      contactEmail: 'bad',
      contactPhone: '123',
    });
    expect(invalid.success).toBe(false);

    const valid = WizardStep1SubmitSchema.parse({
      name: 'Aditya Institute',
      shortCode: 'ait',
      type: 'College',
      address: 'Kakinada, AP',
      contactEmail: 'admin@aditya.edu',
      contactPhone: '+91 9876543210',
      website: 'https://aditya.edu',
    });
    expect(valid.shortCode).toBe('AIT');
  });
});
