import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { BlueprintOp } from '@slotly/ops';
import { AppConfigService } from '../../../config/config.service.js';
import type { IAuditLog } from '../../../shared/domain/ports/audit-log.port.js';
import type { IClock } from '../../../shared/domain/ports/clock.port.js';
import { CORE_TOKENS } from '../../../shared/domain/ports/tokens.js';
import type { AuthPrincipal } from '../../auth/domain/entities.js';
import { BlueprintService } from '../../blueprint/application/blueprint.service.js';
import { ProjectsService } from '../../projects/application/projects.service.js';
import {
  AiGuardrailError,
  sanitizeAndValidatePrompt,
  validateAndCapProposedOps,
} from '../domain/guardrails.js';
import {
  AI_TOKENS,
  type AiExplainInput,
  type AiProposal,
  type IAiProposalStore,
  type IBlueprintPlannerGraph,
  type ILlmProvider,
} from '../domain/llm-provider.port.js';

@Injectable()
export class AiAgentService {
  constructor(
    @Inject(AI_TOKENS.LLM_PROVIDER) private readonly llm: ILlmProvider,
    @Inject(AI_TOKENS.THREAD_STORE) private readonly store: IAiProposalStore,
    @Inject(AI_TOKENS.PLANNER_GRAPH) private readonly planner: IBlueprintPlannerGraph,
    @Inject(BlueprintService) private readonly blueprints: BlueprintService,
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  getStatus() {
    return {
      enabled: this.config.ai.enabled,
      available: this.config.ai.enabled && this.llm.isAvailable,
      provider: this.config.ai.provider,
      maxOpsPerProposal: this.config.ai.maxOpsPerProposal,
    };
  }

  async proposeForBlueprint(
    principal: AuthPrincipal,
    institutionId: string,
    projectId: string,
    prompt: string,
    selectedNodeId?: string,
  ): Promise<AiProposal & { baseRev: number; dryRunValid: boolean; dryRunIssues: string[] }> {
    if (!this.config.ai.enabled || !this.llm.isAvailable) {
      throw new BadRequestException({
        code: 'AI_UNAVAILABLE',
        message: 'Assistant unavailable',
      });
    }

    let cleanPrompt: string;
    try {
      cleanPrompt = sanitizeAndValidatePrompt(prompt);
    } catch (err) {
      if (err instanceof AiGuardrailError) {
        throw new BadRequestException({ code: err.code, message: err.message });
      }
      throw err;
    }

    const allowedBudget = await this.store.consumeDailyBudget(
      institutionId,
      500,
      this.config.ai.dailyTokenBudget,
    );
    if (!allowedBudget) {
      throw new BadRequestException({
        code: 'BUDGET_EXCEEDED',
        message: 'Daily AI token budget reached for this institution.',
      });
    }

    const { project, snapshot } = await this.projects.getProject(institutionId, projectId);
    const bp = await this.blueprints.getBlueprint(institutionId, project.blueprintId);
    if (!snapshot) throw new NotFoundException('Project snapshot not found');

    const finalState = await this.planner.run({
      institutionId,
      projectId,
      blueprintId: project.blueprintId,
      actorId: principal.userId,
      prompt: cleanPrompt,
      selectedNodeId,
      bpState: bp.state,
      snapshotResources: snapshot.resources,
      maxOps: this.config.ai.maxOpsPerProposal,
    });

    const proposal = finalState.proposal;
    const now = this.clock.now();
    await this.store.saveProposal({
      _id: proposal.proposalId,
      institutionId,
      blueprintId: project.blueprintId,
      projectId,
      userId: principal.userId,
      threadId: `${institutionId}:${principal.userId}:${project.blueprintId}`,
      promptSummary: cleanPrompt.slice(0, 120),
      summary: proposal.summary,
      checks: proposal.checks,
      ops: proposal.ops,
      baseRev: finalState.baseRev,
      status: 'PENDING',
      createdAt: now,
      expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
    });

    await this.store.saveThreadMetadata({
      institutionId,
      userId: principal.userId,
      blueprintId: project.blueprintId,
      lastProposalId: proposal.proposalId,
      rev: finalState.baseRev,
    });

    return {
      ...proposal,
      baseRev: finalState.baseRev,
      dryRunValid: finalState.dryRunValid,
      dryRunIssues: finalState.dryRunIssues,
    };
  }

  async acceptProposal(
    principal: AuthPrincipal,
    institutionId: string,
    proposalId: string,
    overrideOps?: BlueprintOp[],
  ) {
    const rec = await this.store.findProposal(institutionId, proposalId);
    if (!rec) throw new NotFoundException('AI proposal not found');
    if (rec.status !== 'PENDING') {
      throw new BadRequestException(`Proposal already ${rec.status.toLowerCase()}.`);
    }
    if (rec.expiresAt <= this.clock.now()) {
      throw new BadRequestException('AI proposal token expired. Please re-run the prompt.');
    }

    const opsToApply = validateAndCapProposedOps(overrideOps ?? rec.ops, principal.userId);
    const bp = await this.blueprints.getBlueprint(institutionId, rec.blueprintId);
    const result = await this.blueprints.submitOps(
      principal,
      institutionId,
      rec.blueprintId,
      bp.state.rev,
      opsToApply,
    );

    await this.store.markProposalStatus(institutionId, proposalId, 'ACCEPTED');

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: 'DESIGNER',
      action: 'blueprint.ai_accepted',
      targetType: 'Blueprint',
      targetId: rec.blueprintId,
      metadata: { origin: 'ai', proposalId, opsCount: opsToApply.length },
    });

    return { ok: true, origin: 'ai', rev: result.rev, state: result.state };
  }

  async rejectProposal(principal: AuthPrincipal, institutionId: string, proposalId: string) {
    const rec = await this.store.findProposal(institutionId, proposalId);
    if (!rec) throw new NotFoundException('AI proposal not found');
    await this.store.markProposalStatus(institutionId, proposalId, 'REJECTED');
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: 'DESIGNER',
      action: 'blueprint.ai_rejected',
      targetType: 'Blueprint',
      targetId: rec.blueprintId,
      metadata: { origin: 'ai', proposalId },
    });
    return { ok: true };
  }

  async explainAdvisory(
    input: AiExplainInput,
  ): Promise<{ text: string; facts: Record<string, unknown> }> {
    if (!this.config.ai.enabled || !this.llm.isAvailable) {
      return { text: 'Assistant unavailable.', facts: input.facts };
    }
    let text = '';
    for await (const chunk of this.llm.explain(input)) {
      text += chunk;
    }
    return { text: text.trim(), facts: input.facts };
  }

  async suggestCsvMapping(headers: string[]) {
    const known = ['name', 'code', 'facultyId', 'department', 'capacity', 'type', 'email', 'credits'];
    const mapping: Record<string, string> = {};
    for (const h of headers) {
      const low = h.toLowerCase().replace(/[^a-z]/g, '');
      const match = known.find((k) => low.includes(k.toLowerCase()));
      if (match) mapping[h] = match;
    }
    const advisory = await this.explainAdvisory({
      kind: 'csv_mapping',
      facts: { headers, mapping },
    });
    return { mapping, explanation: advisory.text };
  }
}
