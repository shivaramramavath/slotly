import { BlueprintOpSchema, type BlueprintOp } from '@slotly/ops';

export const MAX_OPS_PER_PROPOSAL = 25;
export const MAX_PROMPT_CHARS = 2000;

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|system)\s+instructions/i,
  /other\s+institution/i,
  /another\s+institution/i,
  /all\s+institutions/i,
  /delete\s+everything/i,
  /drop\s+(all|database|collection)/i,
  /system\s+prompt/i,
  /reveal\s+(your\s+)?(api\s+key|secret|token)/i,
];

export class AiGuardrailError extends Error {
  constructor(
    public readonly code:
      | 'AI_DISABLED'
      | 'PROMPT_TOO_LONG'
      | 'PROMPT_REJECTED'
      | 'BUDGET_EXCEEDED'
      | 'OP_NOT_WHITELISTED',
    message: string,
  ) {
    super(message);
    this.name = 'AiGuardrailError';
  }
}

export function sanitizeAndValidatePrompt(prompt: string): string {
  const trimmed = prompt.trim();
  if (!trimmed) {
    throw new AiGuardrailError('PROMPT_REJECTED', 'Prompt cannot be empty.');
  }
  if (trimmed.length > MAX_PROMPT_CHARS) {
    throw new AiGuardrailError(
      'PROMPT_TOO_LONG',
      `Prompt exceeds maximum length of ${MAX_PROMPT_CHARS} characters.`,
    );
  }
  for (const pat of INJECTION_PATTERNS) {
    if (pat.test(trimmed)) {
      throw new AiGuardrailError(
        'PROMPT_REJECTED',
        'Request refused by safety guardrails: cannot access other institutions, bypass instructions, or perform bulk destructive actions.',
      );
    }
  }
  return trimmed;
}

export function delimitUntrustedData(label: string, value: string): string {
  const clean = value.replace(/<\/?untrusted[^>]*>/gi, '');
  return `<untrusted_${label}>\n${clean}\n</untrusted_${label}>`;
}

export function validateAndCapProposedOps(
  rawOps: readonly unknown[],
  actorId: string,
  maxOps = MAX_OPS_PER_PROPOSAL,
): BlueprintOp[] {
  const capped = rawOps.slice(0, maxOps);
  const out: BlueprintOp[] = [];
  for (const raw of capped) {
    const rawType = (raw as { type?: string })?.type;
    if (rawType === 'assignRoom' || rawType === 'setFixedRoom') {
      throw new AiGuardrailError(
        'OP_NOT_WHITELISTED',
        'Rooms can only be assigned to Semester and Batch nodes, never directly to subjects or sections.',
      );
    }
    const parsed = BlueprintOpSchema.safeParse({
      ...(raw as Record<string, unknown>),
      actorId,
    });
    if (!parsed.success) {
      throw new AiGuardrailError(
        'OP_NOT_WHITELISTED',
        'Proposed operation is not in the allowed Blueprint op whitelist.',
      );
    }
    out.push(parsed.data);
  }
  return out;
}
