import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateAvailabilityRequestInput,
  DecideAvailabilityRequestInput,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { NotificationCenterService } from '../../../../notifications/application/services/notification-center.service.js';
import {
  AVAILABILITY_REQ_TOKENS,
  type AvailabilityRequestEntity,
  type IAvailabilityRequestsRepository,
} from '../../interfaces/availability-requests.port.js';
import type { FacultyResource } from '../../../domain/entities.js';
import { RESOURCES_TOKENS, type IResourceRepository } from '../../interfaces/resources.ports.js';
import { ResourceService } from '../../services/resource.service.js';

@Injectable()
export class AvailabilityRequestsService {
  constructor(
    @Inject(AVAILABILITY_REQ_TOKENS.REPO)
    private readonly repo: IAvailabilityRequestsRepository,
    @Inject(RESOURCES_TOKENS.RESOURCE_REPO)
    private readonly resourcesRepo: IResourceRepository,
    @Inject(ResourceService) private readonly resourceService: ResourceService,
    @Inject(NotificationCenterService) private readonly notifications: NotificationCenterService,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
  ) {}

  async submitRequest(
    principal: AuthPrincipal,
    institutionId: string,
    input: CreateAvailabilityRequestInput,
  ): Promise<AvailabilityRequestEntity> {
    const allFac = await this.resourcesRepo.findMany<FacultyResource>(institutionId, 'faculty', {
      includeArchived: false,
    });
    const ownFac = allFac.find((f) => f.loginUserId === principal.userId);
    if (!ownFac) {
      throw new NotFoundException('No faculty profile linked to this account');
    }

    const impact = await this.repo.countPublishedImpact(
      institutionId,
      ownFac._id,
      input.unavailableCells,
    );

    const req = await this.repo.create({
      institutionId,
      facultyResourceId: ownFac._id,
      facultyName: ownFac.name,
      facultyUserId: principal.userId,
      unavailableCells: input.unavailableCells,
      reason: input.reason,
      impactCount: impact.count,
      impactSummary: impact.summary,
      flaggedDraftIds: [],
      status: 'PENDING',
    });

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: 'FACULTY',
      action: 'availability.request_submitted',
      targetType: 'availability_request',
      targetId: req._id,
      metadata: { impactCount: impact.count },
    });

    return req;
  }

  async listForDesigner(institutionId: string): Promise<AvailabilityRequestEntity[]> {
    return this.repo.listByInstitution(institutionId);
  }

  async listForFaculty(
    institutionId: string,
    userId: string,
  ): Promise<AvailabilityRequestEntity[]> {
    return this.repo.listByUser(institutionId, userId);
  }

  async decide(
    principal: AuthPrincipal,
    institutionId: string,
    requestId: string,
    input: DecideAvailabilityRequestInput,
  ): Promise<AvailabilityRequestEntity> {
    const req = await this.repo.findById(institutionId, requestId);
    if (!req) throw new NotFoundException('Availability request not found');
    if (req.status !== 'PENDING') {
      throw new BadRequestException('Availability request has already been decided.');
    }

    const now = this.clock.now();
    if (input.decision === 'ACCEPT') {
      const fac = await this.resourcesRepo.findById<FacultyResource>(
        institutionId,
        'faculty',
        req.facultyResourceId,
      );
      if (fac) {
        const merged = [...fac.unavailableCells];
        for (const cell of req.unavailableCells) {
          const slotId = `P${cell.period}`;
          if (!merged.some((m) => m.day === cell.day && m.slotId === slotId)) {
            merged.push({ day: cell.day, slotId });
          }
        }
        await this.resourceService.updateAvailability(
          principal,
          institutionId,
          'faculty',
          fac._id,
          { unavailableCells: merged, expectedV: fac.v },
        );
      }

      const flaggedDraftIds = await this.repo.flagAffectedDrafts(
        institutionId,
        req.facultyResourceId,
        req.unavailableCells,
      );

      await this.repo.updateDecision(institutionId, requestId, {
        status: 'ACCEPTED',
        flaggedDraftIds,
        decisionReason: input.reason ?? 'Accepted by Designer',
        decidedBy: principal.userId,
        decidedAt: now,
      });

      await this.notifications.create({
        institutionId,
        userId: req.facultyUserId,
        type: 'availability.decided',
        title: 'Availability request accepted',
        body: 'Your updated availability is now saved for future timetables.',
        href: '/availability',
      });
    } else {
      await this.repo.updateDecision(institutionId, requestId, {
        status: 'DECLINED',
        decisionReason: input.reason ?? 'Declined by Designer',
        decidedBy: principal.userId,
        decidedAt: now,
      });

      await this.notifications.create({
        institutionId,
        userId: req.facultyUserId,
        type: 'availability.decided',
        title: 'Availability request declined',
        body: input.reason ?? 'Your availability change request was declined.',
        href: '/availability',
      });
    }

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: 'DESIGNER',
      action:
        input.decision === 'ACCEPT'
          ? 'availability.request_accepted'
          : 'availability.request_declined',
      targetType: 'availability_request',
      targetId: requestId,
    });

    return (await this.repo.findById(institutionId, requestId))!;
  }
}
