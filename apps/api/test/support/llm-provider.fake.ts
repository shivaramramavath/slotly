import type { BlueprintOp } from '@slotly/ops';
import type {
  AiExplainInput,
  AiPlanInput,
  AiProposal,
  ILlmProvider,
} from '../../src/modules/ai/application/interfaces/llm-provider.port.js';

function parseSectionCount(prompt: string): number {
  const low = prompt.toLowerCase();
  const wordMatch = low.match(
    /\b(one|two|three|four|five|six|1|2|3|4|5|6|10)\s+(?:more\s+|extra\s+)?sections?\b/,
  );
  if (wordMatch) {
    const w = wordMatch[1]!;
    if (w === 'one' || w === '1') return 1;
    if (w === 'two' || w === '2') return 2;
    if (w === 'three' || w === '3') return 3;
    if (w === 'four' || w === '4') return 4;
    if (w === 'five' || w === '5') return 5;
    if (w === 'six' || w === '6') return 6;
    return Number(w) || 3;
  }
  return 3;
}

export class FakeLlmProvider implements ILlmProvider {
  public readonly isAvailable = true;

  async plan(input: AiPlanInput): Promise<AiProposal> {
    const ts = new Date().toISOString();
    const base = Date.now();
    const low = input.prompt.toLowerCase();
    const ops: BlueprintOp[] = [];
    const checks = ['Semester rules', 'Section limit per semester', 'Working days inherited'];
    let summary = '';

    const numMatch = input.prompt.match(/(\d+)\s+sections?/i);
    const requestedRawCount = numMatch ? Number(numMatch[1]) : parseSectionCount(input.prompt);
    const count = Math.min(25, Math.max(1, requestedRawCount));

    if (low.includes('strength') || low.includes('capacity')) {
      const strengthMatch = input.prompt.match(/\b(\d{2,3})\b/);
      const strength = strengthMatch ? Number(strengthMatch[1]) : 60;
      const target =
        input.context.sectionNames.find((s) =>
          low.includes(s.name.toLowerCase()),
        ) ?? input.context.sectionNames[0];
      if (target) {
        ops.push({
          opId: `ai_${base}_0`,
          schemaVersion: 1,
          actorId: input.actorId,
          ts,
          type: 'setStrength',
          sectionId: target.id,
          strength,
        });
        summary = `Update ${target.name} strength to ${strength} students.`;
      }
    } else if (low.includes('rename')) {
      const target = input.context.sectionNames[0];
      const toMatch = input.prompt.match(/to\s+([A-Za-z0-9\- ]+)/i);
      const nextName = toMatch?.[1]?.trim() ?? 'CSE-Honors';
      if (target) {
        ops.push({
          opId: `ai_${base}_0`,
          schemaVersion: 1,
          actorId: input.actorId,
          ts,
          type: 'renameSection',
          sectionId: target.id,
          name: nextName,
        });
        summary = `Rename ${target.name} to ${nextName}.`;
      }
    } else if (low.includes('remove') || low.includes('delete section')) {
      const target =
        input.context.sectionNames.find((s) => low.includes(s.name.toLowerCase())) ??
        input.context.sectionNames[input.context.sectionNames.length - 1];
      if (target) {
        ops.push({
          opId: `ai_${base}_0`,
          schemaVersion: 1,
          actorId: input.actorId,
          ts,
          type: 'removeSection',
          sectionId: target.id,
        });
        summary = `Remove section ${target.name} from the Blueprint.`;
      }
    } else if (low.includes('period') && input.context.subjectNames.length > 0) {
      const pMatch = input.prompt.match(/\b([1-9]|1[0-9])\b/);
      const periods = pMatch ? Number(pMatch[1]) : 4;
      const sub =
        input.context.subjectNames.find((s) => low.includes(s.name.toLowerCase())) ??
        input.context.subjectNames[0]!;
      ops.push({
        opId: `ai_${base}_0`,
        schemaVersion: 1,
        actorId: input.actorId,
        ts,
        type: 'setPeriodsPerWeek',
        subjectId: sub.id,
        periodsPerWeek: periods,
      });
      summary = `Set ${sub.name} to ${periods} periods per week.`;
    } else {
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const existingNames = new Set(input.context.sectionNames.map((s) => s.name));
      const created: string[] = [];
      let letterIdx = 2;
      for (let i = 0; i < count; i++) {
        let candidate = `CSE-${letters[letterIdx % 26]}`;
        while (existingNames.has(candidate) || created.includes(candidate)) {
          letterIdx++;
          candidate = `CSE-${letters[letterIdx % 26]}${letterIdx >= 26 ? Math.floor(letterIdx / 26) : ''}`;
        }
        created.push(candidate);
        letterIdx++;
        ops.push({
          opId: `ai_${base}_${i}`,
          schemaVersion: 1,
          actorId: input.actorId,
          ts,
          type: 'addSection',
          sectionId: `sec_${candidate.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${base}_${i}`,
          name: candidate,
          strength: 60,
        });
      }
      summary = `I can add ${created.length} section${created.length === 1 ? '' : 's'} (${created.join(', ')}). They inherit its subjects, Mon–Sat working days and 6 periods a day.`;
    }

    return {
      proposalId: `prop_${base}`,
      summary: summary || 'Proposed Blueprint updates ready for review.',
      checks,
      ops,
      estimatedTokens: 320,
    };
  }

  async *explain(input: AiExplainInput): AsyncIterable<string> {
    if (input.kind === 'validation') {
      yield `Validation check: ${String(input.facts.message ?? 'See the structured issue details alongside.')}`;
    } else if (input.kind === 'generation_failure') {
      yield `Generation stopped: ${String(input.facts.reason ?? 'Resource clash prevented a valid timetable.')}`;
    } else if (input.kind === 'diff_summary') {
      yield `Summary: ${String(input.facts.moved ?? 0)} periods moved, ${String(input.facts.facultyChanged ?? 0)} faculty changes, ${String(input.facts.roomsChanged ?? 0)} room changes.`;
    } else if (input.kind === 'csv_mapping') {
      yield 'Suggested column mapping based on header similarity. Please confirm every column before importing.';
    } else {
      yield String(input.facts.reason ?? 'Matched by qualification and workload availability.');
    }
  }

  async proposeBlueprintChanges(input: {
    actorId: string;
    prompt: string;
    contextNodeId?: string;
  }): Promise<AiProposal> {
    return this.plan({
      actorId: input.actorId,
      prompt: input.prompt,
      context: {
        blueprintId: 'bp_default',
        projectId: 'proj_default',
        sectionNames: [
          { id: 'sec_a', name: 'CSE-A', strength: 62 },
          { id: 'sec_b', name: 'CSE-B', strength: 58 },
        ],
        subjectNames: [],
        facultyNames: [],
        roomNames: [],
      },
    });
  }
}
