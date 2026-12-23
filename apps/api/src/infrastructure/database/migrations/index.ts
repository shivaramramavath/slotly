import { parseAppConfig } from '@slotly/config';
import { MongoClient } from 'mongodb';
import { MigrationRunner, type Migration } from '../migrations.js';
import { initialIndexesMigration } from './0001_initial_indexes.js';
import { phase1AuthIndexesMigration } from './0002_phase1_auth_indexes.js';
import { phase2StructureAuditIndexesMigration } from './0003_phase2_structure_audit_indexes.js';
import { phase3ResourceIndexesMigration } from './0004_phase3_resource_indexes.js';
import { phase4ProjectsBlueprintIndexesMigration } from './0005_phase4_projects_blueprint_indexes.js';
import { migration0006Phase6Indexes } from './0006_phase6_constraints_validation_generation_indexes.js';
import { migration0007TimetablesPublishingIndexes } from './0007_timetables_and_publishing_indexes.js';
import { migration0008NotificationsOutboxIndexes } from './0008_notifications_and_outbox_indexes.js';
import { migration0009PlatformAnalyticsAiIndexes } from './0009_platform_analytics_and_ai_indexes.js';
import { migration0010SessionsIdempotencyIndexes } from './0010_sessions_ttl_and_idempotency_indexes.js';
import { migration0011Identities } from './0011_identities.js';

export const ALL_MIGRATIONS: readonly Migration[] = [
  initialIndexesMigration,
  phase1AuthIndexesMigration,
  phase2StructureAuditIndexesMigration,
  phase3ResourceIndexesMigration,
  phase4ProjectsBlueprintIndexesMigration,
  migration0006Phase6Indexes,
  migration0007TimetablesPublishingIndexes,
  migration0008NotificationsOutboxIndexes,
  migration0009PlatformAnalyticsAiIndexes,
  migration0010SessionsIdempotencyIndexes,
  migration0011Identities,
];

export async function runConfiguredMigrations(): Promise<string[]> {
  const cfg = parseAppConfig();
  const client = new MongoClient(cfg.database.mongoUri);
  await client.connect();
  try {
    const runner = new MigrationRunner();
    return await runner.run(client.db(cfg.database.mongoDb), ALL_MIGRATIONS);
  } finally {
    await client.close();
  }
}

const isCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('migrations');

if (isCli) {
  runConfiguredMigrations()
    .then((applied) => {
      console.log('[migrations] Applied:', applied);
    })
    .catch((err) => {
      console.error('[migrations] Failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
