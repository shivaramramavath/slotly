import type {
  FacultyWorkload,
  ImportMode,
  ImportRowStatus,
  ResourceKind,
  RoomType,
  SubjectType,
  UnavailableCell,
} from '@slotly/contracts';
import type { BaseEntity } from '../../../shared/application/interfaces/repository.port.js';

export interface FacultyResource extends BaseEntity {
  kind: 'faculty';
  facultyId: string;
  name: string;
  email: string;
  phone?: string;
  department: string;
  designation: string;
  facultyRoom?: string;
  qualifiedSubjectIds: string[];
  workload: FacultyWorkload;
  unavailableCells: UnavailableCell[];
  loginUserId: string | null;
  archivedAt: Date | null;
  createdBy: string;
}

export interface SubjectResource extends BaseEntity {
  kind: 'subject';
  name: string;
  code: string;
  department: string;
  programScope: string;
  yearOfStudy: string;
  semester: string;
  type: SubjectType;
  periodsPerWeek: number;
  consecutivePeriods: number;
  sessionsPerWeek: number;
  requiredRoomType: RoomType;
  requiredEquipment: string[];
  minCapacity?: number;
  electiveGroup?: string;
  eligibleFacultyIds: string[];
  archivedAt: Date | null;
  createdBy: string;
}

export interface RoomResource extends BaseEntity {
  kind: 'room';
  name: string;
  number: string;
  building: string;
  floor: string;
  capacity: number;
  ownerDepartment: string;
  type: RoomType;
  equipment: string[];
  unavailableCells: UnavailableCell[];
  fixedForSectionId: string | null;
  fixedForTerm: string | null;
  archivedAt: Date | null;
  createdBy: string;
}

export type AnyResource = FacultyResource | SubjectResource | RoomResource;

export interface ResourceUsageItem {
  projectId: string;
  projectName: string;
  projectStatus: 'DRAFT' | 'IN_PROGRESS' | 'READY_TO_PUBLISH' | 'PUBLISHED' | 'ARCHIVED';
  term: string;
  periodsPerWeek: number;
  sectionName?: string;
}

export interface ImportJobEntity extends BaseEntity {
  kind: ResourceKind;
  mode: ImportMode;
  fileName: string;
  headers: string[];
  status: 'STAGED' | 'COMPLETED' | 'FAILED';
  counts: {
    total: number;
    ready: number;
    warning: number;
    error: number;
    duplicate: number;
    imported: number;
    updated: number;
    skipped: number;
    failed: number;
  };
  createdBy: string;
}

export interface ImportRowEntity extends BaseEntity {
  importId: string;
  rowNumber: number;
  raw: Record<string, string>;
  status: ImportRowStatus;
  messages: string[];
}
