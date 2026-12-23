import { Global, Module, type DynamicModule } from '@nestjs/common';
import { AppConfigService } from '../../config/config.service.js';
import type { IObjectStorage } from '../../shared/application/interfaces/object-storage.port.js';
import { CORE_TOKENS } from '../../shared/application/interfaces/tokens.js';
import { MinioObjectStorageAdapter } from './object-storage-minio.adapter.js';

@Global()
@Module({})
export class StorageModule {
  static forRootAsync(override?: IObjectStorage): DynamicModule {
    return {
      module: StorageModule,
      providers: [
        override
          ? { provide: CORE_TOKENS.OBJECT_STORAGE, useValue: override }
          : {
              provide: CORE_TOKENS.OBJECT_STORAGE,
              useFactory: (config: AppConfigService) =>
                new MinioObjectStorageAdapter({
                  endpoint: config.storage.endpoint,
                  bucket: config.storage.bucket,
                  accessKey: config.storage.accessKey,
                  secretKey: config.storage.secretKey,
                }),
              inject: [AppConfigService],
            },
      ],
      exports: [CORE_TOKENS.OBJECT_STORAGE],
    };
  }
}
