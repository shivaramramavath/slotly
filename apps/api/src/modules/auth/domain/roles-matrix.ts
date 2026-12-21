import type { Role } from '@slotly/contracts';
import { AbilityFactory } from './ability.factory.js';
import type { AuthPrincipal } from './entities.js';
import { MATRIX_ROWS, type Action, type Subject } from './permissions.catalog.js';

export interface RoleMatrixRow {
  area: string;
  subject: Subject;
  action: Action;
  permissions: Record<Role, boolean>;
}

const ROLES: Role[] = ['SUPER_ADMIN', 'DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER'];

export function buildRolesMatrixFromCasl(): RoleMatrixRow[] {
  const factory = new AbilityFactory();

  const abilities = Object.fromEntries(
    ROLES.map((role) => {
      const principal: AuthPrincipal = {
        userId: `matrix_${role}`,
        email: `${role.toLowerCase()}@slotly.app`,
        platformRole: role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : null,
        institutionId: role === 'SUPER_ADMIN' ? null : 'inst_matrix',
        role,
        permVersion: 1,
        sessionId: 'sess_matrix',
        accountStatus: 'ACTIVE',
        emailVerified: true,
      };
      return [role, factory.createForPrincipal(principal)];
    }),
  ) as Record<Role, ReturnType<AbilityFactory['createForPrincipal']>>;

  return MATRIX_ROWS.map((row) => ({
    area: row.area,
    subject: row.subject,
    action: row.action,
    permissions: {
      SUPER_ADMIN: abilities.SUPER_ADMIN.can(row.action, row.subject),
      DESIGNER: abilities.DESIGNER.can(row.action, row.subject),
      FACULTY: abilities.FACULTY.can(row.action, row.subject),
      STUDENT: abilities.STUDENT.can(row.action, row.subject),
      VIEWER: abilities.VIEWER.can(row.action, row.subject),
    },
  }));
}
