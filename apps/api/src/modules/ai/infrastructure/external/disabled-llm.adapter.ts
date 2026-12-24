import type {
  AiChatStreamInput,
  AiExplainInput,
  AiPlanInput,
  AiProposal,
  ILlmProvider,
} from '../../application/interfaces/llm-provider.port.js';

export class DisabledLlmAdapter implements ILlmProvider {
  public readonly isAvailable = false;

  async plan(_input: AiPlanInput): Promise<AiProposal> {
    throw new Error('AI assistant is disabled or unconfigured.');
  }

  async *explain(_input: AiExplainInput): AsyncIterable<string> {
    yield 'Assistant unavailable.';
  }

  async *streamChat(_input: AiChatStreamInput): AsyncIterable<string> {
    yield 'Assistant unavailable.';
  }

  async proposeBlueprintChanges(_input: {
    actorId: string;
    prompt: string;
    contextNodeId?: string;
  }): Promise<AiProposal> {
    throw new Error('AI assistant is disabled or unconfigured.');
  }
}
