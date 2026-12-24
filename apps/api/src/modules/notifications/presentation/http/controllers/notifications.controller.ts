import { Controller, ForbiddenException, Get, Inject, Param, Post, Query } from '@nestjs/common';
import { NotificationFilterSchema } from '@slotly/contracts';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { NotificationCenterService } from '../../../application/services/notification-center.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(
    @Inject(NotificationCenterService) private readonly service: NotificationCenterService,
  ) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER')
  @Get()
  list(@CurrentPrincipal() user: AuthPrincipal, @Query('filter') filter?: string) {
    const parsed = NotificationFilterSchema.catch('all').parse(filter);
    return this.service.listForUser(this.requireInst(user), user.userId, parsed);
  }

  @RequireRole('DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER')
  @Post(':id/read')
  markRead(@CurrentPrincipal() user: AuthPrincipal, @Param('id') id: string) {
    return this.service.markRead(this.requireInst(user), user.userId, id);
  }

  @RequireRole('DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER')
  @Post('read-all')
  markAllRead(@CurrentPrincipal() user: AuthPrincipal) {
    return this.service.markAllRead(this.requireInst(user), user.userId);
  }
}
