import { describe, expect, it, vi } from 'vitest';
import { NodemailerEmailAdapter } from '../../src/infrastructure/email/nodemailer-email.adapter.js';

describe('NodemailerEmailAdapter', () => {
  it('sends email via configured SMTP transporter with correlation headers', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: '<msg-123@slotly.local>' });
    const adapter = new NodemailerEmailAdapter(
      {
        host: '127.0.0.1',
        port: 1025,
        senderEmail: 'no-reply@slotly.app',
        senderName: 'Slotly',
      },
      { sendMail } as never,
    );

    const res = await adapter.send({
      to: 'priya@aditya.edu',
      subject: 'Verify email',
      html: '<p>Verify</p>',
      idempotencyKey: 'idem-1',
      tags: ['verify'],
    });

    expect(res).toEqual({
      messageId: '<msg-123@slotly.local>',
      provider: 'smtp',
      accepted: true,
    });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Slotly <no-reply@slotly.app>',
        to: 'priya@aditya.edu',
        subject: 'Verify email',
        headers: expect.objectContaining({
          'X-Slotly-Idempotency-Key': 'idem-1',
          'X-Slotly-Tags': 'verify',
        }),
      }),
    );
  });
});
