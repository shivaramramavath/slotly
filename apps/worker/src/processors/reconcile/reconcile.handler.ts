import type { Db } from 'mongodb';
import type { Logger } from 'pino';

export async function reconcileBlueprintViews(db: Db, logger: Logger): Promise<number> {
  let driftCount = 0;
  const metas = await db
    .collection<{ _id: string; rev: number }>('blueprint_meta')
    .find()
    .toArray();
  for (const m of metas) {
    const nodeDoc = await db
      .collection<{ state?: { rev?: number } }>('bp_nodes')
      .findOne({ blueprintId: m._id, nodeId: 'root' });
    if (nodeDoc?.state?.rev !== undefined && nodeDoc.state.rev < m.rev) {
      driftCount++;
      logger.warn(
        { blueprintId: m._id, metaRev: m.rev, nodeRev: nodeDoc.state.rev },
        'Blueprint view drift detected',
      );
    }
  }
  return driftCount;
}

export async function checkStuckQueuedEmails(
  db: Db,
  logger: Logger,
  now = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * 60 * 1000);
  const stuckCount = await db
    .collection('email_log')
    .countDocuments({ status: 'queued', createdAt: { $lte: cutoff } });
  if (stuckCount > 0) {
    logger.warn({ stuckCount }, 'Detected stuck queued emails');
  }
  return stuckCount;
}

export async function checkStuckGenerationRuns(
  db: Db,
  logger: Logger,
  now = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * 60 * 1000);
  const res = await db.collection('generation_runs').updateMany(
    { status: { $in: ['Queued', 'Running'] }, updatedAt: { $lte: cutoff } },
    {
      $set: {
        status: 'Failed',
        logs: ['Marked failed by stuck-jobs reconciler after timeout.'],
        finishedAt: now,
        updatedAt: now,
      },
    },
  );
  if (res.modifiedCount > 0) {
    logger.warn({ count: res.modifiedCount }, 'Marked stuck generation runs as Failed');
  }
  return res.modifiedCount;
}

export async function handleReconcileJob(deps: {
  db: Db;
  jobName: string;
  logger: Logger;
  now?: Date;
}): Promise<void> {
  const now = deps.now ?? new Date();
  switch (deps.jobName) {
    case 'reconcile-blueprint-views':
      await reconcileBlueprintViews(deps.db, deps.logger);
      return;
    case 'check-stuck-queued-emails':
      await checkStuckQueuedEmails(deps.db, deps.logger, now);
      return;
    case 'check-stuck-jobs':
      await checkStuckGenerationRuns(deps.db, deps.logger, now);
      return;
    default:
      await reconcileBlueprintViews(deps.db, deps.logger);
      await checkStuckQueuedEmails(deps.db, deps.logger, now);
      await checkStuckGenerationRuns(deps.db, deps.logger, now);
  }
}
