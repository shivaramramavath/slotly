import type { FirstProjectStubInput } from '@slotly/contracts';

export { TENANCY_TOKENS } from '../../tenancy.tokens.js';

export interface IFirstProjectCreator {
  createDraftProject(
    institutionId: string,
    actorId: string,
    input: FirstProjectStubInput,
  ): Promise<{ projectId: string; name: string; status: 'DRAFT' }>;
}
