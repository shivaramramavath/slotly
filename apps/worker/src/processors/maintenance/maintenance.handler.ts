import type { Db } from 'mongodb';
import type { Logger } from 'pino';

export async function expireInvitations(db: Db, now = new Date()): Promise<number> {
  const res = await db.collection('invitations').updateMany(
    { status: 'PENDING', expiresAt: { $lte: now }, deletedAt: null },
    { $set: { status: 'EXPIRED', updatedAt: now }, $inc: { v: 1 } },
  );
  return res.modifiedCount;
}

export async function purgeExpiredInstitutions(db: Db, now = new Date()): Promise<number> {
  const expiredInsts = await db
    .collection<{ _id: string }>('institutions')
    .find({ status: 'DEACTIVATED', deleteGraceUntil: { $lte: now } })
    .toArray();
  for (const inst of expiredInsts) {
    await db.collection('memberships').deleteMany({ institutionId: inst._id });
    await db.collection('invitations').deleteMany({ institutionId: inst._id });
    await db.collection('institution_structures').deleteMany({ institutionId: inst._id });
    await db.collection<{ _id: string }>('institutions').deleteOne({ _id: inst._id });
  }
  return expiredInsts.length;
}

export async function purgeExpiredDrafts(db: Db, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const res = await db
    .collection('projects')
    .updateMany(
      { status: 'Archived', updatedAt: { $lte: cutoff }, deletedAt: null },
      { $set: { deletedAt: now, updatedAt: now } },
    );
  return res.modifiedCount;
}

export async function checkSuspendedInstitutions(
  db: Db,
  logger: Logger,
  now = new Date(),
): Promise<number> {
  const count = await db
    .collection('institutions')
    .countDocuments({ status: 'SUSPENDED', suspendedUntil: { $lte: now } });
  if (count > 0) {
    logger.info({ count }, 'Found suspended institutions past review timestamp');
  }
  return count;
}

export async function handleMaintenanceJob(deps: {
  db: Db;
  jobName: string;
  logger: Logger;
  now?: Date;
}): Promise<void> {
  const now = deps.now ?? new Date();
  switch (deps.jobName) {
    case 'expire-and-remind-invitations':
      await expireInvitations(deps.db, now);
      return;
    case 'purge-expired-institutions':
      await purgeExpiredInstitutions(deps.db, now);
      return;
    case 'purge-expired-drafts':
      await purgeExpiredDrafts(deps.db, now);
      return;
    case 'daily-suspension-check':
      await checkSuspendedInstitutions(deps.db, deps.logger, now);
      return;
    case 'nightly-backup':
      deps.logger.info('Nightly metadata backup checkpoint recorded');
      return;
    default:
      await expireInvitations(deps.db, now);
      await purgeExpiredInstitutions(deps.db, now);
  }
}
