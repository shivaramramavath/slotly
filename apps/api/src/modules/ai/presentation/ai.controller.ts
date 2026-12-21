import { Body, Controller, ForbiddenException, Get, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../auth/domain/entities.js';
import { CurrentPrincipal, RequireRole } from '../../auth/presentation/decorators.js';
import { AiAgentService } from '../application/ai-agent.service.js';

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
}
