import { Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT, OUTBOX_PORT } from '../../shared/application/interfaces/tokens.js';
import type { ICache } from '../../shared/application/interfaces/cache.port.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';
import type { IOutbox } from '../../shared/application/interfaces/outbox.port.js';
import { MONGO_CLIENT } from '../../infrastructure/database/database.module.js';
import { CACHE_PORT } from '../../shared/common/interceptors/idempotency.interceptor.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { StructureModule } from '../structure/structure.module.js';
import { AvailabilityRequestsService } from './application/use-cases/availability-requests/availability-requests.service.js';
import { ImportExportService } from './application/use-cases/import-export/import-export.service.js';
import { ResourceExportService } from './application/use-cases/resource-export/resource-export.service.js';
import { ResourceLifecycleService } from './application/use-cases/resource-lifecycle/resource-lifecycle.service.js';
import { ResourceQualificationService } from './application/use-cases/resource-qualification/resource-qualification.service.js';
import { ResourceService } from './application/services/resource.service.js';
import { AVAILABILITY_REQ_TOKENS } from './application/interfaces/availability-requests.port.js';
import { RESOURCES_TOKENS } from './application/interfaces/resources.ports.js';
import { AvailabilityRequestsMongoRepository } from './infrastructure/persistence/repositories/availability-requests-mongo.repository.js';
import { ResourceCacheP0 } from './infrastructure/cache/resource-cache.js';
import { MongoImportRepository } from './infrastructure/persistence/repositories/import-mongo.repository.js';
import {
  MongoResourceRepository,
  MongoResourceUsageProvider,
} from './infrastructure/persistence/repositories/resource-mongo.repository.js';
import { AvailabilityRequestsController } from './presentation/http/controllers/availability-requests.controller.js';
import { ResourceController } from './presentation/http/controllers/resource.controller.js';

@Module({
  imports: [StructureModule, NotificationsModule],
  controllers: [ResourceController, AvailabilityRequestsController],
  providers: [
    {
      provide: RESOURCES_TOKENS.RESOURCE_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new MongoResourceRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: RESOURCES_TOKENS.IMPORT_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new MongoImportRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: RESOURCES_TOKENS.USAGE_PROVIDER,
      useFactory: (client: MongoClient) => new MongoResourceUsageProvider(client.db()),
      inject: [MONGO_CLIENT],
    },
    {
      provide: RESOURCES_TOKENS.RESOURCE_CACHE,
      useFactory: (cache: ICache, outbox: IOutbox) => new ResourceCacheP0(cache, outbox),
      inject: [CACHE_PORT, OUTBOX_PORT],
    },
    ResourceLifecycleService,
    ResourceQualificationService,
    ResourceExportService,
    ResourceService,
    ImportExportService,
    {
      provide: AVAILABILITY_REQ_TOKENS.REPO,
      useClass: AvailabilityRequestsMongoRepository,
    },
    AvailabilityRequestsService,
  ],
  exports: [RESOURCES_TOKENS.RESOURCE_REPO, ResourceService, AvailabilityRequestsService],
})
export class ResourcesModule {}
