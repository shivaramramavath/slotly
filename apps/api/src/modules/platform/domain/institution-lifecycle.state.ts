import { DomainConflictError } from '../../../shared/domain/exceptions/domain.error.js';

export type InstitutionLifecycleStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
export type InstitutionLifecycleAction = 'SUSPEND' | 'REACTIVATE' | 'DEACTIVATE';

const TRANSITION_TABLE: Record<
  InstitutionLifecycleStatus,
  Partial<Record<InstitutionLifecycleAction, InstitutionLifecycleStatus>>
> = {
  ACTIVE: {
    SUSPEND: 'SUSPENDED',
    DEACTIVATE: 'DEACTIVATED',
  },
  SUSPENDED: {
    REACTIVATE: 'ACTIVE',
    DEACTIVATE: 'DEACTIVATED',
  },
  DEACTIVATED: {
    // Deactivated is terminal
  },
};

export function transitionInstitutionStatus(
  current: InstitutionLifecycleStatus,
  action: InstitutionLifecycleAction,
): InstitutionLifecycleStatus {
  const next = TRANSITION_TABLE[current]?.[action];
  if (!next) {
    throw new DomainConflictError(
      `Invalid institution lifecycle transition: ${current} -> ${action}`,
      'INVALID_LIFECYCLE_TRANSITION',
    );
  }
  return next;
}
