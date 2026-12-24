import type { NotificationFilter, NotificationType } from '@slotly/contracts';
import type { BaseEntity } from '../../../../shared/application/interfaces/repository.port.js';

export const NOTIFICATIONS_TOKENS = {
  IN_APP_REPO: Symbol('IN_APP_NOTIFICATIONS_REPO'),
  USER_NOTIFIER: Symbol('USER_NOTIFIER'),
} as const;

export interface InAppNotificationEntity extends BaseEntity {
  userId: string;
  type: NotificationType;
  category: 'publishing' | 'generation' | 'workload' | 'system';
  title: string;
  body: string;
  href?: string;
  readAt: Date | null;
}

export interface IInAppNotificationsRepository {
  create(
    doc: Omit<
      InAppNotificationEntity,
      '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<InAppNotificationEntity>;
  listForUser(
    institutionId: string,
    userId: string,
    filter: NotificationFilter,
  ): Promise<InAppNotificationEntity[]>;
  markRead(institutionId: string, userId: string, id: string, now: Date): Promise<void>;
  markAllRead(institutionId: string, userId: string, now: Date): Promise<void>;
}

export interface IUserNotifier {
  emitNotification(userId: string, notification: InAppNotificationEntity): void;
}
