import { Inject, Injectable } from '@nestjs/common';
import type { NotificationPreferences, UpdateProfileRequest } from '@slotly/contracts';
import { authenticator } from 'otplib';
import {
  DomainNotFoundError,
  DomainValidationError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import { DEFAULT_NOTIFICATION_PREFS } from '../../../domain/entities.js';
import { AUTH_TOKENS, type IUserRepository } from '../../interfaces/auth.ports.js';

@Injectable()
export class AuthProfileService {
  constructor(@Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository) {}

  async updateProfile(userId: string, dto: UpdateProfileRequest) {
    await this.users.updateFields(userId, dto);
    return { ok: true };
  }

  async setupTwoFactor(userId: string) {
    const user = await this.users.findById(userId);
    if (!user) throw new DomainNotFoundError('User not found');
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, 'Slotly', secret);
    await this.users.updateFields(userId, {
      twoFactor: { enabled: false, secret },
    });
    return { secret, otpauthUrl };
  }

  async enableTwoFactor(userId: string, code: string) {
    const user = await this.users.findById(userId);
    if (!user?.twoFactor?.secret) {
      throw new DomainValidationError('Two-factor setup has not been started');
    }
    const ok = authenticator.verify({ token: code, secret: user.twoFactor.secret });
    if (!ok) {
      throw new DomainValidationError('Invalid verification code');
    }
    await this.users.updateFields(userId, {
      twoFactor: { enabled: true, secret: user.twoFactor.secret },
    });
    return { enabled: true };
  }

  async disableTwoFactor(userId: string) {
    await this.users.updateFields(userId, { twoFactor: { enabled: false } });
    return { enabled: false };
  }

  async getNotifications(userId: string): Promise<NotificationPreferences> {
    const user = await this.users.findById(userId);
    return user?.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS;
  }

  async updateNotifications(userId: string, prefs: NotificationPreferences) {
    await this.users.updateFields(userId, { notificationPrefs: prefs });
    return prefs;
  }
}
