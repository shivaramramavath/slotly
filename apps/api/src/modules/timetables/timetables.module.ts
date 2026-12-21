import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BlueprintModule } from '../blueprint/blueprint.module.js';
import { ConstraintsModule } from '../constraints/constraints.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { TimetableValidationService } from './application/timetable-validation.service.js';
import { TimetableVersionsService } from './application/timetable-versions.service.js';
import { TimetableService } from './application/timetable.service.js';
import { TIMETABLES_TOKENS } from './domain/ports.js';
import { RedisLuaOccupancyIndex } from './infrastructure/occupancy-lua.js';
import { ExcelTimetableExporter } from './infrastructure/timetable-excel.exporter.js';
import {
  TimetableOpsMongoRepository,
  TimetableVersionsMongoStore,
} from './infrastructure/timetable-mongo.repository.js';
import { EditorGateway } from './presentation/editor.gateway.js';
import { TimetablesController } from './presentation/timetables.controller.js';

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
