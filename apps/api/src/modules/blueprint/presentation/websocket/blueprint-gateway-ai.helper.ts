import type { Server, Socket } from 'socket.io';
import type { ILlmProvider } from '../../../ai/application/interfaces/llm-provider.port.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import type { BlueprintService } from '../../application/services/blueprint.service.js';

export async function dispatchAiPrompt(
  server: Server,
  client: Socket,
  llm: ILlmProvider,
  body: { blueprintId: string; prompt: string; contextNodeId?: string },
) {
  const principal = client.data.principal as AuthPrincipal | undefined;
  if (!principal?.institutionId) return { ok: false, error: 'UNAUTHORIZED' };

  const proposal = await llm.proposeBlueprintChanges({
    actorId: principal.userId,
    prompt: body.prompt,
    contextNodeId: body.contextNodeId,
  });

  client.emit('chat:proposal', proposal);
  server.to(`bp:${body.blueprintId}`).emit('bp:preview', {
    proposalId: proposal.proposalId,
    ops: proposal.ops,
  });
  return { ok: true, proposal };
}

export async function dispatchAiAccept(
  server: Server,
  client: Socket,
  blueprint: BlueprintService,
  scheduleValidation: (institutionId: string, blueprintId: string) => void,
  body: { blueprintId: string; proposalId: string; baseRev: number; ops: unknown[] },
) {
  const principal = client.data.principal as AuthPrincipal | undefined;
  if (!principal?.institutionId) return { ok: false, error: 'UNAUTHORIZED' };

  const result = await blueprint.submitOps(
    principal,
    principal.institutionId,
    body.blueprintId,
    body.baseRev,
    body.ops,
  );

  server.to(`bp:${body.blueprintId}`).emit('bp:ops', {
    rev: result.rev,
    ops: body.ops,
    origin: 'ai',
    actorId: principal.userId,
    state: result.state,
  });
  server.to(`bp:${body.blueprintId}`).emit('bp:preview:clear', {
    proposalId: body.proposalId,
  });
  scheduleValidation(principal.institutionId, body.blueprintId);
  return { ok: true, rev: result.rev };
}
