import type {
  InstitutionType,
  StructureLevel,
  StructureNode,
  TimetableDefaults,
} from '@slotly/contracts';
import type { BaseEntity } from '../../../shared/application/interfaces/repository.port.js';

export interface InstitutionStructureEntity extends BaseEntity {
  defaultsVersion: number;
  type: InstitutionType;
  academicYear: string;
  currentTerm: string;
  yearOfStudyLabel: string;
  semesterLabel: string;
  levels: StructureLevel[];
  nodes: StructureNode[];
  timetableDefaults: TimetableDefaults;
}
