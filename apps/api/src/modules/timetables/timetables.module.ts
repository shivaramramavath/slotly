import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BlueprintModule } from '../blueprint/blueprint.module.js';
import { ConstraintsModule } from '../constraints/constraints.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { TimetableValidationService } from './application/use-cases/timetable-validation/timetable-validation.service.js';
import { TimetableVersionsService } from './application/use-cases/timetable-versions/timetable-versions.service.js';
import { TimetableService } from './application/services/timetable.service.js';
import { TIMETABLES_TOKENS } from './application/interfaces/timetables.ports.js';
import { RedisLuaOccupancyIndex } from './infrastructure/cache/occupancy-lua.js';
import { ExcelTimetableExporter } from './infrastructure/external/timetable-excel.exporter.js';
import {
  TimetableOpsMongoRepository,
  TimetableVersionsMongoStore,
} from './infrastructure/persistence/repositories/timetable-mongo.repository.js';
import { EditorGateway } from './presentation/websocket/editor.gateway.js';
import { TimetablesController } from './presentation/http/controllers/timetables.controller.js';

@Module({
  imports: [AuthModule, ProjectsModule, BlueprintModule, ConstraintsModule],
  controllers: [TimetablesController],
  providers: [
    { provide: TIMETABLES_TOKENS.VERSIONS_REPO, useClass: TimetableVersionsMongoStore },
    { provide: TIMETABLES_TOKENS.OPS_REPO, useClass: TimetableOpsMongoRepository },
    { provide: TIMETABLES_TOKENS.OCCUPANCY_INDEX, useClass: RedisLuaOccupancyIndex },
    { provide: TIMETABLES_TOKENS.WORKBOOK_EXPORTER, useClass: ExcelTimetableExporter },
    TimetableValidationService,
    TimetableVersionsService,
    TimetableService,
    EditorGateway,
  ],
  exports: [TimetableService, EditorGateway, TIMETABLES_TOKENS.VERSIONS_REPO],
})
export class TimetablesModule {}
