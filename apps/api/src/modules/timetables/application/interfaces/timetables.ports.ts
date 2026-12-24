import type { TimetableGridCell, TimetableOp } from '@slotly/ops';
import type { TimetableOpLogEntity, TimetableVersionEntity, TimetableVersionStatus } from '../../domain/entities.js';

export const TIMETABLES_TOKENS = {
  VERSIONS_REPO: Symbol('TIMETABLE_VERSIONS_STORE'),
  OPS_REPO: Symbol('TIMETABLE_OPS_REPO'),
  OCCUPANCY_INDEX: Symbol('TIMETABLE_OCCUPANCY_INDEX'),
  WORKBOOK_EXPORTER: Symbol('TIMETABLE_WORKBOOK_EXPORTER'),
} as const;

export interface ITimetableWorkbookExporter {
  exportWorkbook(input: {
    projectName: string;
    versionNumber: number;
    cells: TimetableGridCell[];
    sectionNames: Map<string, string>;
    subjectNames: Map<string, string>;
    facultyNames: Map<string, string>;
    roomNames: Map<string, string>;
  }): Promise<{ filename: string; buffer: Buffer }>;
}

export interface ITimetableVersionsStore {
  findById(institutionId: string, versionId: string): Promise<TimetableVersionEntity | null>;
  findLatestDraft(institutionId: string, projectId: string): Promise<TimetableVersionEntity | null>;
  findPublished(institutionId: string, projectId: string): Promise<TimetableVersionEntity | null>;
  findByPublicToken(token: string): Promise<TimetableVersionEntity | null>;
  listByProject(institutionId: string, projectId: string): Promise<TimetableVersionEntity[]>;
  countByProject(institutionId: string, projectId: string): Promise<number>;
  create(version: Omit<TimetableVersionEntity, '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>): Promise<TimetableVersionEntity>;
  updateDraftGrid(
    institutionId: string,
    draftId: string,
    rev: number,
    cells: TimetableGridCell[],
  ): Promise<void>;
  updateFields(
    institutionId: string,
    versionId: string,
    patch: Partial<TimetableVersionEntity>,
  ): Promise<void>;
  updateStatus(
    institutionId: string,
    versionId: string,
    status: TimetableVersionStatus,
    extra?: Partial<TimetableVersionEntity>,
  ): Promise<void>;
}

export interface ITimetableOpsRepository {
  appendOpsWithMajority(entries: Omit<TimetableOpLogEntity, '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>[]): Promise<void>;
  listOpsSince(institutionId: string, draftId: string, sinceRev: number): Promise<TimetableOpLogEntity[]>;
  hasOpId(institutionId: string, draftId: string, opId: string): Promise<boolean>;
}

export interface OccupancyMoveCheck {
  facultyId: string;
  roomId: string;
  sectionId: string;
  fromSlot: string;
  toSlot: string;
}

export type OccupancyMoveResult =
  | { ok: true; nextRev: number }
  | {
      ok: false;
      code: 'NOT_SEEDED' | 'STALE_REV' | 'FACULTY_CONFLICT' | 'ROOM_CONFLICT' | 'SECTION_CONFLICT';
      holder?: string;
    };

export interface IOccupancyIndex {
  seedFromGrid(draftId: string, rev: number, cells: readonly TimetableGridCell[]): Promise<void>;
  atomicMoveCheckAndCommit(
    draftId: string,
    expectedRev: number,
    move: OccupancyMoveCheck,
  ): Promise<OccupancyMoveResult>;
  clearDraft(draftId: string): Promise<void>;
}

export type { TimetableOp };
