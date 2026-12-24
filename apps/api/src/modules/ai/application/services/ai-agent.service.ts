import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  getEffectiveNodeRooms,
  hasNodeResourceOverrides,
  resolveNodeResources,
  type BlueprintOp,
} from '@slotly/ops';
import { AppConfigService } from '../../../../config/config.service.js';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import { BlueprintService } from '../../../blueprint/application/services/blueprint.service.js';
import { ProjectsService } from '../../../projects/application/services/projects.service.js';
import {
  AiGuardrailError,
  sanitizeAndValidatePrompt,
  validateAndCapProposedOps,
} from '../../domain/guardrails.js';
import {
  classifyAiIntent,
  isInstitutionResourceRequest,
  isSubjectRoomAssignmentRequest,
  parseStructuredAttachment,
  stripPiiFromText,
} from '../../domain/intent.js';
import {
  AI_TOKENS,
  type AiExplainInput,
  type AiProposal,
  type IAiProposalStore,
  type IBlueprintPlannerGraph,
  type ILlmProvider,
} from '../interfaces/llm-provider.port.js';

@Injectable()
export class AiAgentService {
  private readonly activeRuns = new Map<string, AbortController>();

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

  cancelRun(runId: string): { ok: boolean } {
    const ac = this.activeRuns.get(runId);
    if (ac) {
      ac.abort();
      this.activeRuns.delete(runId);
      return { ok: true };
    }
    return { ok: false };
  }

  async getBudgetUsage(institutionId: string) {
    if (!this.store.getDailyBudgetUsage) {
      return { used: 0, limit: this.config.ai.dailyTokenBudget, percent: 0 };
    }
    return this.store.getDailyBudgetUsage(institutionId, this.config.ai.dailyTokenBudget);
  }

  async listThreads(institutionId: string, userId: string, projectId: string) {
    return this.store.listThreads ? this.store.listThreads(institutionId, userId, projectId) : [];
  }

  async renameThread(institutionId: string, threadId: string, title: string) {
    await this.store.renameThread?.(institutionId, threadId, title);
    return { ok: true };
  }

  async deleteThread(institutionId: string, threadId: string) {
    await this.store.deleteThread?.(institutionId, threadId);
    return { ok: true };
  }

  async listMessages(institutionId: string, threadId: string) {
    return this.store.listMessages ? this.store.listMessages(institutionId, threadId) : [];
  }

  async recordFeedback(
    institutionId: string,
    userId: string,
    threadId: string,
    messageId: string,
    rating: 'up' | 'down',
    comment?: string,
  ) {
    await this.store.saveFeedback?.({
      _id: `fb_${Date.now()}_${randomUUID().slice(0, 6)}`,
      institutionId,
      threadId,
      messageId,
      userId,
      rating,
      comment,
      createdAt: this.clock.now(),
    });
    return { ok: true };
  }

  parseAttachment(filename: string, content: string) {
    const ext = filename.split('.').pop()?.toLowerCase() ?? '';
    const allowed = new Set(['csv', 'tsv', 'txt', 'json']);
    if (!allowed.has(ext)) {
      throw new BadRequestException({
        code: 'FILE_REJECTED',
        message: `Unsupported file type ".${ext}". Allowed: CSV, TSV, TXT, JSON.`,
      });
    }
    if (content.length > 512_000) {
      throw new BadRequestException({
        code: 'FILE_REJECTED',
        message: 'File exceeds the 500 KB inline extraction limit.',
      });
    }
    return parseStructuredAttachment(filename, content);
  }

  async streamChatForBlueprint(params: {
    principal: AuthPrincipal;
    institutionId: string;
    projectId: string;
    prompt: string;
    threadId?: string;
    selectedNodeId?: string;
    attachmentSummary?: string;
    emit: (event: string, data: unknown) => void;
    externalSignal?: AbortSignal;
  }): Promise<void> {
    const runId = `run_${Date.now()}_${randomUUID().slice(0, 6)}`;
    const ac = new AbortController();
    this.activeRuns.set(runId, ac);
    if (params.externalSignal) {
      params.externalSignal.addEventListener('abort', () => ac.abort(), { once: true });
    }

    const heartbeat = setInterval(() => {
      if (!ac.signal.aborted) {
        params.emit('heartbeat', { ts: Date.now() });
      }
    }, 5000);

    try {
      let cleanPrompt: string;
      try {
        cleanPrompt = sanitizeAndValidatePrompt(stripPiiFromText(params.prompt));
      } catch (err) {
        const msg = err instanceof AiGuardrailError ? err.message : 'Invalid prompt';
        params.emit('error', { code: 'VALIDATION_FAILED', message: msg, retryable: false });
        return;
      }

      const { project, snapshot } = await this.projects.getProject(
        params.institutionId,
        params.projectId,
      );
      const bp = await this.blueprints.getBlueprint(params.institutionId, project.blueprintId);
      if (!snapshot) {
        params.emit('error', {
          code: 'VALIDATION_FAILED',
          message: 'Project snapshot not found',
          retryable: false,
        });
        return;
      }

      const threadId =
        params.threadId?.trim() ||
        `thr_${params.institutionId}_${params.principal.userId}_${params.projectId}`;
      const userMsgId = `msg_u_${Date.now()}`;
      const assistantMsgId = `msg_a_${Date.now() + 1}`;
      const now = this.clock.now();

      await this.store.upsertThread?.({
        _id: threadId,
        institutionId: params.institutionId,
        userId: params.principal.userId,
        projectId: params.projectId,
        blueprintId: project.blueprintId,
        title: cleanPrompt.slice(0, 60),
      });

      await this.store.saveMessage?.({
        _id: userMsgId,
        threadId,
        institutionId: params.institutionId,
        role: 'user',
        content: cleanPrompt,
        createdAt: now,
      });

      params.emit('started', { runId, threadId, messageId: assistantMsgId });

      const intent = classifyAiIntent(cleanPrompt);
      const hierarchyNodes = (bp.state.hierarchyNodes ?? []).filter(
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
        ...bp.state.sections
          .filter((s) => !seen.has(s.sectionId))
          .map((s) => ({
            id: s.sectionId,
            level: 'section' as const,
            label: s.name,
            strength: s.strength,
          })),
      ];
      const contextSummary = {
        blueprintId: project.blueprintId,
        projectId: params.projectId,
        sectionNames: bp.state.sections.map((s) => ({
          id: s.sectionId,
          name: s.name,
          strength: s.strength,
        })),
        subjectNames: bp.state.subjects.map((s) => ({
          id: s.subjectId,
          code: s.code,
          name: s.name,
          periodsPerWeek: s.periodsPerWeek,
        })),
        facultyNames: snapshot.resources.faculty.map((f) => ({ id: f.id, name: f.name })),
        roomNames: snapshot.resources.rooms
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
          const pool = getEffectiveNodeRooms(bp.state, n.id);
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
        inheritanceSummary: (bp.state.hierarchyNodes ?? []).map((n) => {
          const res = resolveNodeResources(bp.state, n.id);
          return {
            id: n.id,
            label: n.label,
            level: n.level,
            facultyCount: res.faculty.filter((f) => f.status !== 'DISABLED').length,
            subjectCount: res.subjects.filter((s) => s.status !== 'DISABLED').length,
            roomCount: res.rooms.filter((r) => r.status !== 'DISABLED').length,
            hasOverrides: hasNodeResourceOverrides(bp.state, n.id),
          };
        }),
        selectedNodeId: params.selectedNodeId,
      };

      if (isInstitutionResourceRequest(cleanPrompt)) {
        const guidance =
          'Institution nodes do not manage resources. **Faculty**, **subjects**, and **rooms** are managed by the **Department** and inherited by its academic descendants.';
        params.emit('token', { seq: 1, text: guidance });
        await this.store.saveMessage?.({
          _id: assistantMsgId,
          threadId,
          institutionId: params.institutionId,
          role: 'assistant',
          content: guidance,
          createdAt: this.clock.now(),
        });
        const usage = await this.getBudgetUsage(params.institutionId);
        params.emit('done', { messageId: assistantMsgId, budget: usage });
        return;
      }

      if (isSubjectRoomAssignmentRequest(cleanPrompt)) {
        const guidance =
          'Rooms can only be assigned to **Section** or **Batch** nodes — never to Semester or Subject nodes.\n\nTry one of these instead:\n- `"Assign Room 201 and 202 to Section 1"`\n- `"Assign Room 301 to Batch 1"`';
        params.emit('token', { seq: 1, text: guidance });
        await this.store.saveMessage?.({
          _id: assistantMsgId,
          threadId,
          institutionId: params.institutionId,
          role: 'assistant',
          content: guidance,
          createdAt: this.clock.now(),
        });
        const usage = await this.getBudgetUsage(params.institutionId);
        params.emit('done', { messageId: assistantMsgId, budget: usage });
        return;
      }

      if (intent === 'greeting') {
        const reply = `Hi! I'm **Slotly AI**, your schedule assistant for **${project.name}** (${bp.state.sections.length} sections, ${bp.state.subjects.length} subjects).\n\nYou can ask me to:\n- **Add sections** or adjust student strength\n- **Assign qualified faculty** or **allocate rooms**\n- **Explain** validation checks or summarize what's missing`;
        params.emit('token', { seq: 1, text: reply });
        await this.store.saveMessage?.({
          _id: assistantMsgId,
          threadId,
          institutionId: params.institutionId,
          role: 'assistant',
          content: reply,
          createdAt: this.clock.now(),
        });
        const usage = await this.getBudgetUsage(params.institutionId);
        params.emit('done', { messageId: assistantMsgId, budget: usage });
        return;
      }

      if (!this.config.ai.enabled || !this.llm.isAvailable) {
        params.emit('error', {
          code: 'AI_UNAVAILABLE',
          message: 'Assistant unavailable. Configure GROQ_API_KEY to enable live AI responses.',
          retryable: false,
        });
        return;
      }

      const allowedBudget = await this.store.consumeDailyBudget(
        params.institutionId,
        250,
        this.config.ai.dailyTokenBudget,
      );
      if (!allowedBudget) {
        params.emit('error', {
          code: 'BUDGET_EXCEEDED',
          message: 'Daily AI token budget reached for this institution.',
          retryable: false,
        });
        return;
      }

      if (intent === 'question' && this.llm.streamChat) {
        params.emit('step', { step: 'Reading the blueprint', status: 'done' });
        const history = this.store.listMessages
          ? (await this.store.listMessages(params.institutionId, threadId)).map((m) => ({
              role: m.role,
              content: m.content,
            }))
          : [];

        let seq = 0;
        let fullText = '';
        for await (const chunk of this.llm.streamChat({
          prompt: cleanPrompt,
          context: contextSummary,
          history,
          attachmentSummary: params.attachmentSummary,
          signal: ac.signal,
        })) {
          if (ac.signal.aborted) break;
          seq += 1;
          fullText += chunk;
          params.emit('token', { seq, text: chunk });
        }

        const finalContent = fullText.trim() || 'Stopped.';
        await this.store.saveMessage?.({
          _id: assistantMsgId,
          threadId,
          institutionId: params.institutionId,
          role: 'assistant',
          content: finalContent,
          createdAt: this.clock.now(),
        });
        const usage = await this.getBudgetUsage(params.institutionId);
        params.emit('done', { messageId: assistantMsgId, budget: usage });
        return;
      }

      // Structured planning flow with progress steps
      params.emit('step', { step: 'Reading the blueprint', status: 'done' });
      params.emit('step', { step: 'Checking structure rules', status: 'done' });
      params.emit('step', { step: 'Planning changes', status: 'active' });

      const finalState = await Promise.race([
        this.planner.run({
          institutionId: params.institutionId,
          projectId: params.projectId,
          blueprintId: project.blueprintId,
          actorId: params.principal.userId,
          prompt: cleanPrompt,
          selectedNodeId: params.selectedNodeId,
          bpState: bp.state,
          snapshotResources: snapshot.resources,
          maxOps: this.config.ai.maxOpsPerProposal,
        }),
        new Promise<never>((_resolve, reject) => {
          const t = setTimeout(
            () => reject(Object.assign(new Error('AI planning timed out'), { code: 'AI_TIMEOUT' })),
            60_000,
          );
          ac.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(t);
              reject(Object.assign(new Error('Cancelled by user'), { code: 'CANCELLED' }));
            },
            { once: true },
          );
        }),
      ]);

      if (ac.signal.aborted) return;

      params.emit('step', { step: 'Planning changes', status: 'done' });
      params.emit('step', { step: 'Validating the plan', status: 'done' });

      const proposal = finalState.proposal;
      await this.store.saveProposal({
        _id: proposal.proposalId,
        institutionId: params.institutionId,
        blueprintId: project.blueprintId,
        projectId: params.projectId,
        userId: params.principal.userId,
        threadId,
        promptSummary: cleanPrompt.slice(0, 120),
        summary: proposal.summary,
        checks: proposal.checks,
        ops: proposal.ops,
        baseRev: finalState.baseRev,
        status: 'PENDING',
        createdAt: now,
        expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
      });

      params.emit('proposal', {
        ...proposal,
        baseRev: finalState.baseRev,
        dryRunValid: finalState.dryRunValid,
        dryRunIssues: finalState.dryRunIssues,
      });

      await this.store.saveMessage?.({
        _id: assistantMsgId,
        threadId,
        institutionId: params.institutionId,
        role: 'assistant',
        content: proposal.summary,
        proposalId: proposal.proposalId,
        facts: proposal.checks,
        createdAt: this.clock.now(),
      });

      const usage = await this.getBudgetUsage(params.institutionId);
      params.emit('done', { messageId: assistantMsgId, budget: usage });
    } catch (err) {
      const e = err as { code?: string; status?: number; message?: string };
      if (e.code === 'CANCELLED' || ac.signal.aborted) {
        params.emit('done', { cancelled: true });
        return;
      }
      const code =
        e.code === 'AI_TIMEOUT'
          ? 'AI_TIMEOUT'
          : e.status === 429
            ? 'AI_RATE_LIMITED'
            : 'AI_UNAVAILABLE';
      params.emit('error', {
        code,
        message: e.message ?? 'AI request failed',
        retryable: true,
      });
    } finally {
      clearInterval(heartbeat);
      this.activeRuns.delete(runId);
    }
  }
}
