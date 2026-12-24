import type { Db } from 'mongodb';
import { COLLECTIONS } from '../../../../../infrastructure/database/mongodb/collections.js';

export async function inspectInstitutionReadOnly(db: Db, institutionId: string) {
  const [institution, projects] = await Promise.all([
    db
      .collection<{ _id: string; name: string; status: string }>(COLLECTIONS.INSTITUTIONS)
      .findOne({ _id: institutionId }),
    db
      .collection<{ _id: string; name: string; term: string; status: string }>(COLLECTIONS.PROJECTS)
      .find({ institutionId, deletedAt: null })
      .toArray(),
  ]);
  return { institution, projects };
}

export async function exportInstitutionCompliance(
  db: Db,
  institutionId: string,
): Promise<Record<string, unknown>> {
  const [institution, memberships, projects, faculty, rooms, subjects] = await Promise.all([
    db.collection<{ _id: string }>(COLLECTIONS.INSTITUTIONS).findOne({ _id: institutionId }),
    db.collection(COLLECTIONS.MEMBERSHIPS).find({ institutionId }).toArray(),
    db.collection(COLLECTIONS.PROJECTS).find({ institutionId, deletedAt: null }).toArray(),
    db.collection('resources_faculty').find({ institutionId, deletedAt: null }).toArray(),
    db.collection('resources_rooms').find({ institutionId, deletedAt: null }).toArray(),
    db.collection('resources_subjects').find({ institutionId, deletedAt: null }).toArray(),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    institution,
    membershipsCount: memberships.length,
    projects,
    resources: { faculty, rooms, subjects },
  };
}
