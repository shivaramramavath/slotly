import type {
  EmailMessage,
  EmailSendResult,
  IEmailProvider,
} from '../../src/shared/application/interfaces/email-provider.port.js';
import type { IIdGenerator } from '../../src/shared/application/interfaces/id-generator.port.js';
import { UlidGenerator } from '../../src/shared/common/utils/id-generator.adapter.js';

export interface StoredEmail extends EmailMessage {
  messageId: string;
  sentAt: Date;
}

export class FakeEmailProvider implements IEmailProvider {
  private readonly sent: StoredEmail[] = [];

  constructor(private readonly idGen: IIdGenerator = new UlidGenerator()) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const messageId = `fake_${this.idGen.nextId()}`;
    this.sent.push({
      ...message,
      messageId,
      sentAt: new Date(),
    });
    return {
      messageId,
      provider: 'fake',
      accepted: true,
    };
  }

  listSent(): StoredEmail[] {
    return [...this.sent];
  }

  clear(): void {
    this.sent.length = 0;
  }
}
