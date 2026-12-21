import { AbilityBuilder, createMongoAbility, type MongoAbility } from '@casl/ability';
import type { AuthPrincipal } from './entities.js';
import {
  PERMISSIONS_CATALOG,
  type Action,
  type Subject,
} from './permissions.catalog.js';

export type { Action, Subject };
export type AppAbility = MongoAbility<[Action, Subject]>;

export class AbilityFactory {
  createForPrincipal(principal: AuthPrincipal): AppAbility {
    const { can, cannot, build } = new AbilityBuilder<AppAbility>(createMongoAbility);

    // Every authenticated active user can manage their own account settings
    can('manage', 'AccountSettings');

    const roleKey =
      principal.platformRole === 'SUPER_ADMIN'
        ? 'SUPER_ADMIN'
        : principal.institutionId && principal.role
          ? principal.role
          : null;

    if (!roleKey) {
      return build();
    }

    const grants = PERMISSIONS_CATALOG[roleKey] ?? [];
    for (const grant of grants) {
      if (grant.inverted) {
        cannot(grant.action, grant.subject);
      } else {
        can(grant.action, grant.subject);
      }
    }

    return build();
  }
}
