import type {
  ConstraintLimit,
  HardRuleConfig,
  SoftPreferenceConfig,
} from '@slotly/contracts';
import type { BaseEntity } from '../../../shared/application/interfaces/repository.port.js';

export interface ConstraintSetEntity extends BaseEntity {
  projectId: string;
  version: number;
  versionLabel: string;
  hardRules: HardRuleConfig[];
  softPreferences: SoftPreferenceConfig[];
  limits: ConstraintLimit[];
  updatedBy: string;
}

export function buildDefaultHardRules(): HardRuleConfig[] {
  return [
    {
      id: 'HARD_NO_FACULTY_CONFLICT',
      title: 'A faculty member cannot teach two classes at once',
      description: '',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_NO_ROOM_CONFLICT',
      title: 'A room cannot be used by two sections at once',
      description: '',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_NO_SECTION_CONFLICT',
      title: 'A section cannot have two subjects at once',
      description: '',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_FACULTY_AVAILABILITY',
      title: 'Faculty availability is respected',
      description: 'Never in a period marked unavailable.',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_ROOM_AVAILABILITY',
      title: 'Room availability is respected',
      description: 'Never in a period the room is closed.',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_FIXED_CLASSROOM',
      title: "A section's fixed classroom is used for its regular classes",
      description: 'Labs and specialist subjects may use other compatible rooms. It does not fill every period.',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_CONSECUTIVE_LAB_BLOCKS',
      title: 'Required lab blocks stay consecutive',
      description: 'A 2-period lab is never split.',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_ROOM_CAPACITY',
      title: 'Room capacity fits the section strength',
      description: '',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_ROOM_TYPE_EQUIPMENT',
      title: 'Room type and equipment match the subject',
      description: 'Every room assignment also respects room restrictions.',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_FACULTY_QUALIFIED',
      title: 'Faculty are qualified for what they teach',
      description: '',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_ALL_MANDATORY_PERIODS',
      title: 'Mandatory subject periods are all scheduled',
      description: '',
      enabled: true,
      type: 'REQUIRED',
      source: 'INHERITED',
    },
    {
      id: 'HARD_FACULTY_WORKLOAD_LIMIT',
      title: 'Faculty workload stays within the hard limit',
      description: 'Off means an over-limit load becomes a warning, not an error.',
      enabled: true,
      type: 'CONFIGURABLE',
      source: 'INHERITED',
    },
  ];
}

export function buildDefaultSoftPreferences(): SoftPreferenceConfig[] {
  return [
    {
      id: 'SOFT_BALANCE_FACULTY_WORKLOAD',
      title: 'Balance faculty workload',
      enabled: true,
      priority: 'High',
      source: 'INHERITED',
    },
    {
      id: 'SOFT_MINIMISE_STUDENT_GAPS',
      title: 'Minimise student free periods',
      enabled: true,
      priority: 'Medium',
      source: 'INHERITED',
    },
    {
      id: 'SOFT_SPREAD_SUBJECTS_EVENLY',
      title: 'Spread subjects evenly across the week',
      enabled: true,
      priority: 'Medium',
      source: 'INHERITED',
    },
    {
      id: 'SOFT_AVOID_DIFFICULT_IN_ROW',
      title: 'Avoid many difficult subjects in a row',
      enabled: true,
      priority: 'Low',
      source: 'INHERITED',
    },
    {
      id: 'SOFT_AVOID_LABS_LAST_PERIOD',
      title: 'Avoid labs in the last period',
      enabled: true,
      priority: 'High',
      source: 'INHERITED',
    },
    {
      id: 'SOFT_MINIMISE_ROOM_CHANGES',
      title: 'Minimise unnecessary room changes',
      enabled: true,
      priority: 'Medium',
      source: 'INHERITED',
    },
    {
      id: 'SOFT_DISTRIBUTE_DIFFERENT_DAYS',
      title: 'Distribute each subject over different days',
      enabled: true,
      priority: 'Medium',
      source: 'INHERITED',
    },
    {
      id: 'SOFT_RESPECT_PREFERRED_PERIODS',
      title: 'Respect preferred teaching periods',
      enabled: false,
      priority: null,
      source: 'OPTIONAL',
    },
  ];
}

export { buildDefaultLimits } from './default-limits.js';
