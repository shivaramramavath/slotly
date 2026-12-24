import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { AiAgentService } from '../../../application/services/ai-agent.service.js';

const ProposeSchema = z.object({
  prompt: z.string().min(1).max(2000),
  selectedNodeId: z.string().optional(),
});

const ExplainSchema = z.object({
  kind: z.enum(['validation', 'generation_failure', 'diff_summary', 'csv_mapping', 'auto_assign']),
  facts: z.record(z.unknown()),
});

const CsvMappingSchema = z.object({
  headers: z.array(z.string()).min(1).max(50),
});

const StreamChatSchema = z.object({
  prompt: z.string().min(1).max(2000),
  threadId: z.string().optional(),
  selectedNodeId: z.string().optional(),
  attachmentSummary: z.string().max(12000).optional(),
});

const RenameThreadSchema = z.object({
  title: z.string().min(1).max(120),
});

const FeedbackSchema = z.object({
  messageId: z.string().min(1),
  rating: z.enum(['up', 'down']),
  comment: z.string().max(500).optional(),
});

const ParseAttachmentSchema = z.object({
  filename: z.string().min(1).max(200),
  content: z.string().max(600000),
});

@Controller('ai')
export class AiController {
  constructor(@Inject(AiAgentService) private readonly agent: AiAgentService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER')
  @Get('status')
  status() {
    return this.agent.getStatus();
  }

  @RequireRole('DESIGNER')
  @Post('projects/:projectId/propose')
  propose(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(ProposeSchema)) body: unknown,
  ) {
    const parsed = ProposeSchema.parse(body);
    return this.agent.proposeForBlueprint(
      user,
      this.requireInst(user),
      projectId,
      parsed.prompt,
      parsed.selectedNodeId,
    );
  }

  @RequireRole('DESIGNER')
  @Post('proposals/:proposalId/accept')
  accept(@CurrentPrincipal() user: AuthPrincipal, @Param('proposalId') proposalId: string) {
    return this.agent.acceptProposal(user, this.requireInst(user), proposalId);
  }

  @RequireRole('DESIGNER')
  @Post('proposals/:proposalId/reject')
  reject(@CurrentPrincipal() user: AuthPrincipal, @Param('proposalId') proposalId: string) {
    return this.agent.rejectProposal(user, this.requireInst(user), proposalId);
  }

  @RequireRole('DESIGNER')
  @Post('explain')
  explain(@Body(new ZodValidationPipe(ExplainSchema)) body: unknown) {
    const parsed = ExplainSchema.parse(body);
    return this.agent.explainAdvisory(parsed);
  }

  @RequireRole('DESIGNER')
  @Post('csv-mapping')
  csvMapping(@Body(new ZodValidationPipe(CsvMappingSchema)) body: unknown) {
    const parsed = CsvMappingSchema.parse(body);
    return this.agent.suggestCsvMapping(parsed.headers);
  }

  @RequireRole('DESIGNER')
  @Post('projects/:projectId/stream')
  async stream(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(StreamChatSchema)) body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const parsed = StreamChatSchema.parse(body);
    const institutionId = this.requireInst(user);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const ac = new AbortController();
    req.on('close', () => ac.abort());

    const emit = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    await this.agent.streamChatForBlueprint({
      principal: user,
      institutionId,
      projectId,
      prompt: parsed.prompt,
      threadId: parsed.threadId,
      selectedNodeId: parsed.selectedNodeId,
      attachmentSummary: parsed.attachmentSummary,
      emit,
      externalSignal: ac.signal,
    });

    if (!res.writableEnded) {
      res.end();
    }
  }

  @RequireRole('DESIGNER')
  @Post('runs/:runId/cancel')
  cancelRun(@Param('runId') runId: string) {
    return this.agent.cancelRun(runId);
  }

  @RequireRole('DESIGNER')
  @Get('budget')
  budget(@CurrentPrincipal() user: AuthPrincipal) {
    return this.agent.getBudgetUsage(this.requireInst(user));
  }

  @RequireRole('DESIGNER')
  @Get('projects/:projectId/threads')
  listThreads(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.agent.listThreads(this.requireInst(user), user.userId, projectId);
  }

  @RequireRole('DESIGNER')
  @Get('threads/:threadId/messages')
  listMessages(@CurrentPrincipal() user: AuthPrincipal, @Param('threadId') threadId: string) {
    return this.agent.listMessages(this.requireInst(user), threadId);
  }

  @RequireRole('DESIGNER')
  @Patch('threads/:threadId')
  renameThread(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('threadId') threadId: string,
    @Body(new ZodValidationPipe(RenameThreadSchema)) body: unknown,
  ) {
    const parsed = RenameThreadSchema.parse(body);
    return this.agent.renameThread(this.requireInst(user), threadId, parsed.title);
  }

  @RequireRole('DESIGNER')
  @Delete('threads/:threadId')
  deleteThread(@CurrentPrincipal() user: AuthPrincipal, @Param('threadId') threadId: string) {
    return this.agent.deleteThread(this.requireInst(user), threadId);
  }

  @RequireRole('DESIGNER')
  @Post('threads/:threadId/feedback')
  feedback(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('threadId') threadId: string,
    @Body(new ZodValidationPipe(FeedbackSchema)) body: unknown,
  ) {
    const parsed = FeedbackSchema.parse(body);
    return this.agent.recordFeedback(
      this.requireInst(user),
      user.userId,
      threadId,
      parsed.messageId,
      parsed.rating,
      parsed.comment,
    );
  }

  @RequireRole('DESIGNER')
  @Post('attachments/parse')
  parseAttachment(@Body(new ZodValidationPipe(ParseAttachmentSchema)) body: unknown) {
    const parsed = ParseAttachmentSchema.parse(body);
    return this.agent.parseAttachment(parsed.filename, parsed.content);
  }
}
