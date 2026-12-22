import { describe, expect, it, vi } from 'vitest';
import pino from 'pino';
import { PermanentJobError } from '../../common/errors.js';
import { handleEmailJob } from './email.handler.js';

describe('email.handler', () => {
  const logger = pino({ level: 'silent' });
  const cfg = {
    transport: 'smtp' as const,
    senderEmail: 'noreply@slotly.test',
    senderName: 'Slotly',
    webhookToken: 'test-webhook-token-123456',
    smtpHost: '127.0.0.1',
    smtpPort: 1025,
    smtpSecure: false,
    templates: {
      verifyEmail: 1,
      invitation: 2,
      invitationReminder: 3,
      resetPassword: 4,
      generationFinished: 5,
      generationFailed: 6,
      accountSuspended: 7,
      passwordChanged: 8,
    },
  };

  it('blocks suppressed recipients and updates email_log', async () => {
    const updateOne = vi.fn().mockResolvedValue({ modifiedCount: 1 });
    const db = {
      collection: (name: string) =>
        name === 'suppression_list'
          ? { findOne: vi.fn().mockResolvedValue({ reason: 'hard_bounce' }) }
          : { updateOne },
    } as never;

    const res = await handleEmailJob({
      db,
      cfg,
      logger,
      transporterOverride: {
        sendMail: vi.fn().mockResolvedValue({ messageId: '<test@slotly.test>' }),
      } as never,
      payload: {
        emailLogId: 'elog_1',
        to: 'bounced@example.com',
        templateKey: 'invite',
        params: {},
      },
    });
    expect(res.status).toBe('blocked');
    expect(updateOne).toHaveBeenCalledWith(
      { _id: 'elog_1' },
      expect.objectContaining({ $set: expect.objectContaining({ status: 'blocked' }) }),
    );
  });

  it('dispatches unsuppressed email and marks email_log sent', async () => {
    const updateOne = vi.fn().mockResolvedValue({ modifiedCount: 1 });
    const db = {
      collection: (name: string) =>
        name === 'suppression_list'
          ? { findOne: vi.fn().mockResolvedValue(null) }
          : { updateOne },
    } as never;

    const res = await handleEmailJob({
      db,
      cfg,
      logger,
      transporterOverride: {
        sendMail: vi.fn().mockResolvedValue({ messageId: '<test@slotly.test>' }),
      } as never,
      payload: {
        emailLogId: 'elog_2',
        to: 'user@example.com',
        templateKey: 'verify',
        params: { code: '123' },
      },
    });
    expect(res.status).toBe('sent');
    expect(updateOne).toHaveBeenCalledWith(
      { _id: 'elog_2' },
      expect.objectContaining({ $set: expect.objectContaining({ status: 'sent' }) }),
    );
  });

  it('throws PermanentJobError on invalid payload', async () => {
    await expect(
      handleEmailJob({
        db: {} as never,
        cfg,
        logger,
        payload: { emailLogId: '', to: 'not-an-email', templateKey: '', params: {} },
      }),
    ).rejects.toBeInstanceOf(PermanentJobError);
  });
});
