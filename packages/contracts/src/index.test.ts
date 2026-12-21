import { describe, expect, it } from 'vitest';
import {
  ErrorResponseSchema,
  RoleSchema,
  SocketEventSchema,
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
});
