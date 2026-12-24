import type { Db } from 'mongodb';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../../../shared/common/utils/id-generator.adapter.js';
import { BaseRepository } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import type { InstitutionStructureEntity } from '../../../domain/entities.js';

export class StructureRepository extends BaseRepository<InstitutionStructureEntity> {
  constructor(
    db: Db,
    idGen: IIdGenerator = new UlidGenerator(),
    clock: IClock = new SystemClock(),
  ) {
    super(db, 'institution_structures', idGen, clock);
  }

  async findByInstitution(institutionId: string): Promise<InstitutionStructureEntity | null> {
    const list = await this.findMany(institutionId);
    return list[0] ?? null;
  }
}
