import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Role } from '@slotly/contracts';
import type { AuthPrincipal } from '../../../domain/entities.js';

export const IS_PUBLIC_KEY = 'slotly:isPublic';
export const ALLOW_UNVERIFIED_KEY = 'slotly:allowUnverified';
export const REQUIRED_ROLES_KEY = 'slotly:requiredRoles';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const AllowUnverified = () => SetMetadata(ALLOW_UNVERIFIED_KEY, true);
export const RequireRole = (...roles: Role[]) => SetMetadata(REQUIRED_ROLES_KEY, roles);

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthPrincipal => {
    const req = ctx.switchToHttp().getRequest<{ principal: AuthPrincipal }>();
    return req.principal;
  },
);
