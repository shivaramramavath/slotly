import type { FirstProjectStubInput } from '@slotly/contracts';

export const TENANCY_TOKENS = {
  FIRST_PROJECT_CREATOR: Symbol('FIRST_PROJECT_CREATOR'),
} as const;

export interface IFirstProjectCreator {
  createDraftProject(
    institutionId: string,
    actorId: string,
    input: FirstProjectStubInput,
  ): Promise<{ projectId: string; name: string; status: 'DRAFT' }>;
}
