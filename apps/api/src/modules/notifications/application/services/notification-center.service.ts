import { Inject, Injectable } from '@nestjs/common';
import type { NotificationFilter, NotificationType } from '@slotly/contracts';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import {
  NOTIFICATIONS_TOKENS,
  type IInAppNotificationsRepository,
  type IUserNotifier,
  type InAppNotificationEntity,
} from '../interfaces/notifications.ports.js';

function categoryForType(type: NotificationType): InAppNotificationEntity['category'] {
  if (type === 'timetable.published') return 'publishing';
  if (type === 'generation.completed' || type === 'generation.failed') return 'generation';
  if (type === 'workload.alert' || type === 'availability.requested' || type === 'availability.decided') {
    return 'workload';
  }
  return 'system';
}

@Injectable()
export class NotificationCenterService {
  constructor(
    @Inject(NOTIFICATIONS_TOKENS.IN_APP_REPO)
    private readonly repo: IInAppNotificationsRepository,
    @Inject(NOTIFICATIONS_TOKENS.USER_NOTIFIER)
    private readonly notifier: IUserNotifier,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
  ) {}

  async create(params: {
    institutionId: string;
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    href?: string;
  }): Promise<InAppNotificationEntity> {
    const entity = await this.repo.create({
      institutionId: params.institutionId,
      userId: params.userId,
      type: params.type,
      category: categoryForType(params.type),
      title: params.title,
      body: params.body,
      href: params.href,
      readAt: null,
    });
    this.notifier.emitNotification(params.userId, entity);
    return entity;
  }

  async listForUser(
    institutionId: string,
    userId: string,
    filter: NotificationFilter = 'all',
  ): Promise<InAppNotificationEntity[]> {
    return this.repo.listForUser(institutionId, userId, filter);
  }

  async markRead(institutionId: string, userId: string, id: string): Promise<{ ok: true }> {
    await this.repo.markRead(institutionId, userId, id, this.clock.now());
    return { ok: true };
  }

  async markAllRead(institutionId: string, userId: string): Promise<{ ok: true }> {
    await this.repo.markAllRead(institutionId, userId, this.clock.now());
    return { ok: true };
  }
}
