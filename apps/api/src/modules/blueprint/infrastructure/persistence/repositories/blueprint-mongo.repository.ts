import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import type { BlueprintValidationReport } from '@slotly/validation';
import type { Collection, Db } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import { TenantRequiredError } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import type {
  BlueprintMetaEntity,
  BlueprintOpLogEntry,
  IBlueprintRepository,
  ValidationRunEntity,
} from '../../../application/interfaces/blueprint.ports.js';

function requireTenant(institutionId: string, op: string): void {
  if (!institutionId || institutionId.trim() === '') {
    throw new TenantRequiredError(op);
  }
}

interface BpNodesDoc {
  _id: string;
  institutionId: string;
  blueprintId: string;
  nodeId: string;
  state: BlueprintDocumentState;
  updatedAt: Date;
}

export class MongoBlueprintRepository implements IBlueprintRepository {
  private readonly metaCol: Collection<BlueprintMetaEntity>;
  private readonly opsCol: Collection<BlueprintOpLogEntry>;
  private readonly nodesCol: Collection<BpNodesDoc>;
  private readonly valCol: Collection<ValidationRunEntity>;
  private readonly layoutCol: Collection<{
    _id: string;
    institutionId: string;
    blueprintId: string;
    positions: Record<string, { x: number; y: number }>;
    updatedAt: Date;
  }>;
  private readonly institutionsCol: Collection<{ _id: string; name?: string }>;

  constructor(
    db: Db,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {
    this.metaCol = db.collection<BlueprintMetaEntity>('blueprint_meta');
    this.opsCol = db.collection<BlueprintOpLogEntry>('bp_ops');
    this.nodesCol = db.collection<BpNodesDoc>('bp_nodes');
    this.valCol = db.collection<ValidationRunEntity>('validation_runs');
    this.layoutCol = db.collection('bp_canvas_layout');
    this.institutionsCol = db.collection<{ _id: string; name?: string }>('institutions');
  }

  async initializeBlueprint(
    institutionId: string,
    projectId: string,
    blueprintId: string,
    initialState: BlueprintDocumentState,
  ): Promise<void> {
    requireTenant(institutionId, 'initializeBlueprint');
    const now = this.clock.now();
    await this.metaCol.insertOne({
      _id: blueprintId,
      institutionId,
      projectId,
      rev: initialState.rev,
      undoStacks: {},
      redoStacks: {},
      createdAt: now,
      updatedAt: now,
    });
    await this.nodesCol.insertOne({
      _id: `${blueprintId}:root`,
      institutionId,
      blueprintId,
      nodeId: 'root',
      state: initialState,
      updatedAt: now,
    });
  }

  async getMeta(institutionId: string, blueprintId: string): Promise<BlueprintMetaEntity | null> {
    requireTenant(institutionId, 'getBlueprintMeta');
    return this.metaCol.findOne({ institutionId, _id: blueprintId });
  }

  async getState(
    institutionId: string,
    blueprintId: string,
  ): Promise<BlueprintDocumentState | null> {
    requireTenant(institutionId, 'getBlueprintState');
    const doc = await this.nodesCol.findOne({ institutionId, blueprintId, nodeId: 'root' });
    return doc?.state ?? null;
  }

  async hasOpId(institutionId: string, blueprintId: string, opId: string): Promise<boolean> {
    requireTenant(institutionId, 'hasOpId');
    const found = await this.opsCol.findOne({ institutionId, blueprintId, opId });
    return found !== null;
  }

  async appendOpsWriteThrough(
    institutionId: string,
    blueprintId: string,
    entries: BlueprintOpLogEntry[],
    nextRev: number,
    nextState: BlueprintDocumentState,
    undoStacks: Record<string, BlueprintOp[][]>,
    redoStacks: Record<string, BlueprintOp[][]>,
  ): Promise<void> {
    requireTenant(institutionId, 'appendOpsWriteThrough');
    if (entries.length > 0) {
      // Write-through to bp_ops with w:majority before acking
      await this.opsCol.insertMany(entries, { writeConcern: { w: 'majority' } });
    }
    const now = this.clock.now();
    await this.metaCol.updateOne(
      { institutionId, _id: blueprintId },
      { $set: { rev: nextRev, undoStacks, redoStacks, updatedAt: now } },
      { writeConcern: { w: 'majority' } },
    );
    await this.nodesCol.updateOne(
      { institutionId, blueprintId, nodeId: 'root' },
      { $set: { state: nextState, updatedAt: now } },
    );
  }

  async listOpsSince(
    institutionId: string,
    blueprintId: string,
    sinceRev: number,
  ): Promise<BlueprintOpLogEntry[]> {
    requireTenant(institutionId, 'listOpsSince');
    return this.opsCol
      .find({ institutionId, blueprintId, rev: { $gt: sinceRev } })
      .sort({ rev: 1 })
      .toArray();
  }

  async saveValidationRun(
    institutionId: string,
    blueprintId: string,
    rev: number,
    report: BlueprintValidationReport,
  ): Promise<ValidationRunEntity> {
    requireTenant(institutionId, 'saveValidationRun');
    const run: ValidationRunEntity = {
      _id: this.idGen.nextId(),
      institutionId,
      blueprintId,
      rev,
      report,
      createdAt: this.clock.now(),
    };
    await this.valCol.insertOne(run);
    return run;
  }

  async getLatestValidationRun(
    institutionId: string,
    blueprintId: string,
  ): Promise<ValidationRunEntity | null> {
    requireTenant(institutionId, 'getLatestValidationRun');
    return this.valCol
      .find({ institutionId, blueprintId })
      .sort({ createdAt: -1 })
      .limit(1)
      .next();
  }

  async getLayout(
    institutionId: string,
    blueprintId: string,
  ): Promise<Record<string, { x: number; y: number }>> {
    requireTenant(institutionId, 'getLayout');
    const doc = await this.layoutCol.findOne({ institutionId, blueprintId });
    return doc?.positions ?? {};
  }

  async saveLayout(
    institutionId: string,
    blueprintId: string,
    positions: Record<string, { x: number; y: number }>,
  ): Promise<void> {
    requireTenant(institutionId, 'saveLayout');
    await this.layoutCol.updateOne(
      { institutionId, blueprintId },
      {
        $set: {
          institutionId,
          blueprintId,
          positions,
          updatedAt: this.clock.now(),
        },
        $setOnInsert: { _id: `${blueprintId}:layout` },
      },
      { upsert: true },
    );
  }

  async getInstitutionName(institutionId: string): Promise<string | null> {
    requireTenant(institutionId, 'getInstitutionName');
    const doc = await this.institutionsCol.findOne({ _id: institutionId });
    return doc?.name?.trim() || null;
  }
}
