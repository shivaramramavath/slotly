import { Inject, Injectable } from '@nestjs/common';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import {
  applyBlueprintOps,
  getEffectiveNodeRooms,
  hasNodeResourceOverrides,
  resolveNodeResources,
  type BlueprintDocumentState,
} from '@slotly/ops';
import { evaluateBlueprint, type ValidationSnapshot } from '@slotly/validation';
import { validateAndCapProposedOps } from '../../domain/guardrails.js';
import { isInstitutionResourceRequest, isSubjectRoomAssignmentRequest } from '../../domain/intent.js';
import {
  AI_TOKENS,
  type AiContextSummary,
  type AiProposal,
  type IBlueprintPlannerGraph,
  type ILlmProvider,
} from '../../application/interfaces/llm-provider.port.js';

const BlueprintGraphState = Annotation.Root({
  institutionId: Annotation<string>,
  projectId: Annotation<string>,
  blueprintId: Annotation<string>,
  actorId: Annotation<string>,
  prompt: Annotation<string>,
  selectedNodeId: Annotation<string | undefined>,
  intent: Annotation<'plan' | 'explain'>,
  context: Annotation<AiContextSummary | null>,
  baseRev: Annotation<number>,
  proposal: Annotation<AiProposal | null>,
  repairCount: Annotation<number>,
  repairIssues: Annotation<string[]>,
  dryRunValid: Annotation<boolean>,
});

@Injectable()
export class LangGraphBlueprintPlanner implements IBlueprintPlannerGraph {
  constructor(@Inject(AI_TOKENS.LLM_PROVIDER) private readonly llm: ILlmProvider) {}

  async run(params: {
    institutionId: string;
    projectId: string;
    blueprintId: string;
    actorId: string;
    prompt: string;
    selectedNodeId?: string;
    bpState: BlueprintDocumentState;
    snapshotResources: ValidationSnapshot;
    maxOps: number;
  }) {
    const graph = new StateGraph(BlueprintGraphState)
      .addNode('classifyIntent', async (st) => ({
        intent: st.prompt.toLowerCase().startsWith('explain') ? ('explain' as const) : ('plan' as const),
      }))
      .addNode('loadContext', async (st) => {
        const hierarchyNodes = (params.bpState.hierarchyNodes ?? []).filter(
          (n) => n.level === 'section' || n.level === 'batch',
        );
        const seen = new Set(hierarchyNodes.map((n) => n.id));
        const roomNodes = [
          ...hierarchyNodes.map((n) => ({
            id: n.id,
            level: n.level as 'section' | 'batch',
            label: n.label,
            strength: n.strength,
          })),
          ...params.bpState.sections
            .filter((s) => !seen.has(s.sectionId))
            .map((s) => ({
              id: s.sectionId,
              level: 'section' as const,
              label: s.name,
              strength: s.strength,
            })),
        ];

        const context: AiContextSummary = {
          blueprintId: params.blueprintId,
          projectId: params.projectId,
          sectionNames: params.bpState.sections.map((s) => ({
            id: s.sectionId,
            name: s.name,
            strength: s.strength,
          })),
          subjectNames: params.bpState.subjects.map((s) => ({
            id: s.subjectId,
            code: s.code,
            name: s.name,
            periodsPerWeek: s.periodsPerWeek,
          })),
          facultyNames: params.snapshotResources.faculty
            .filter((f) => !f.archived)
            .map((f) => ({ id: f.id, name: f.name })),
          roomNames: params.snapshotResources.rooms
            .filter((r) => !r.archived && r.type !== 'faculty_room')
            .map((r) => ({
              id: r.id,
              name: r.name,
              type: r.type,
              capacity: r.capacity,
              equipment: r.equipment,
              unavailableCount: r.unavailableSlots?.length ?? 0,
            })),
          sectionAndBatchNodes: roomNodes.map((n) => {
            const pool = getEffectiveNodeRooms(params.bpState, n.id);
            return {
              id: n.id,
              label: n.label,
              level: n.level,
              strength: n.strength,
              ownRoomIds: pool.ownRoomIds,
              inheritedRoomIds: pool.inheritedRoomIds,
              parentSectionId: pool.parentSectionId,
            };
          }),
          inheritanceSummary: (params.bpState.hierarchyNodes ?? []).map((n) => {
            const res = resolveNodeResources(params.bpState, n.id);
            return {
              id: n.id,
              label: n.label,
              level: n.level,
              facultyCount: res.faculty.filter((f) => f.status !== 'DISABLED').length,
              subjectCount: res.subjects.filter((s) => s.status !== 'DISABLED').length,
              roomCount: res.rooms.filter((r) => r.status !== 'DISABLED').length,
              hasOverrides: hasNodeResourceOverrides(params.bpState, n.id),
            };
          }),
          selectedNodeId: st.selectedNodeId,
        };
        return { context, baseRev: params.bpState.rev };
      })
      .addNode('planOps', async (st) => {
        if (isInstitutionResourceRequest(st.prompt)) {
          return {
            proposal: {
              proposalId: `prop_${Date.now()}`,
              summary:
                'Institution nodes do not manage resources. Faculty, subjects, and rooms are managed by the Department and inherited by its academic descendants.',
              checks: ['Institution has no resource ownership; Department is the resource root'],
              ops: [],
              estimatedTokens: 0,
            },
          };
        }
        if (isSubjectRoomAssignmentRequest(st.prompt)) {
          return {
            proposal: {
              proposalId: `prop_${Date.now()}`,
              summary:
                'Rooms can only be assigned to Section or Batch nodes — never to Semester or Subject nodes. Try asking me to assign rooms to a Section or Batch instead (for example: "Assign Room 201 to Section 1" or "Assign Room 301 to Batch 1").',
              checks: ['Room assignment is centralized at Section and Batch levels'],
              ops: [],
              estimatedTokens: 0,
            },
          };
        }
        try {
          const plan = await this.llm.plan({
            actorId: st.actorId,
            prompt: st.prompt,
            context: st.context!,
            repairIssues: st.repairIssues,
          });
          const validatedOps = validateAndCapProposedOps(plan.ops, st.actorId, params.maxOps);
          return { proposal: { ...plan, ops: validatedOps } };
        } catch (err) {
          return {
            proposal: {
              proposalId: `prop_${Date.now()}`,
              summary: 'Could not generate valid operations yet.',
              checks: [],
              ops: [],
              estimatedTokens: 300,
            },
            repairIssues: [err instanceof Error ? err.message : 'Invalid operation format'],
          };
        }
      })
      .addNode('dryRunValidate', async (st) => {
        if (!st.proposal || st.proposal.ops.length === 0) {
          return { dryRunValid: false, repairIssues: ['No valid operations proposed'] };
        }
        const dryRes = applyBlueprintOps(params.bpState, st.proposal.ops);
        const rep = evaluateBlueprint(params.snapshotResources, dryRes.state);
        const opIssues = rep.issues
          .filter((i) => i.severity === 'error' && i.ruleId !== 'BP_MISSING_REQUIRED_SUBJECT')
          .map((i) => i.message);
        return {
          dryRunValid: opIssues.length === 0,
          repairIssues: opIssues,
          repairCount: st.repairCount + 1,
        };
      })
      .addEdge(START, 'classifyIntent')
      .addEdge('classifyIntent', 'loadContext')
      .addEdge('loadContext', 'planOps')
      .addEdge('planOps', 'dryRunValidate')
      .addConditionalEdges('dryRunValidate', (st) => {
        if (!st.dryRunValid && st.repairCount < 2) return 'planOps';
        return END;
      })
      .compile();

    const finalState = await graph.invoke({
      institutionId: params.institutionId,
      projectId: params.projectId,
      blueprintId: params.blueprintId,
      actorId: params.actorId,
      prompt: params.prompt,
      selectedNodeId: params.selectedNodeId,
      intent: 'plan',
      context: null,
      baseRev: params.bpState.rev,
      proposal: null,
      repairCount: 0,
      repairIssues: [],
      dryRunValid: true,
    });

    return {
      proposal: finalState.proposal!,
      baseRev: finalState.baseRev,
      dryRunValid: finalState.dryRunValid,
      dryRunIssues: finalState.repairIssues,
    };
  }
}
