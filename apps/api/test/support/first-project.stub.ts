import type { FirstProjectStubInput } from '@slotly/contracts';
import type { IFirstProjectCreator } from '../../src/modules/platform/domain/ports.js';

export class StubFirstProjectCreator implements IFirstProjectCreator {
  async createDraftProject(
    _institutionId: string,
    _actorId: string,
    input: FirstProjectStubInput,
  ): Promise<{ projectId: string; name: string; status: 'DRAFT' }> {
    return {
      projectId: `proj_stub_${Date.now()}`,
      name: input.name,
      status: 'DRAFT',
    };
  }
}
