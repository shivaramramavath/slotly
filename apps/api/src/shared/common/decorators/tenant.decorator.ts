import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import { DomainForbiddenError } from '../../domain/exceptions/domain.error.js';

export const AUDITED_ACTION_KEY = 'slotly:audited_action';
export const Audited = (action: string) => SetMetadata(AUDITED_ACTION_KEY, action);

export const Tenant = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<{ principal?: { institutionId?: string | null } }>();
  const instId = req.principal?.institutionId;
  if (!instId) {
    throw new DomainForbiddenError('No active institution', 'TENANT_FORBIDDEN');
  }
  return instId;
});
