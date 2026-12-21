import type { EmailTemplateKey } from '@slotly/contracts';

export type EmailDeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'soft_bounce'
  | 'hard_bounce'
  | 'blocked'
  | 'invalid_email'
  | 'spam'
  | 'unsubscribed'
  | 'failed';

export interface EmailLogEntity {
  _id: string;
  institutionId: string | null;
  to: string;
  templateKey: EmailTemplateKey;
  params: Record<string, unknown>;
  status: EmailDeliveryStatus;
  providerMessageId?: string | null;
  invitationId?: string | null;
  tsEvent?: Date | null;
  lastError?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SuppressionEntry {
  _id: string;
  email: string;
  reason: 'hard_bounce' | 'unsubscribed' | 'spam';
  createdAt: Date;
}
