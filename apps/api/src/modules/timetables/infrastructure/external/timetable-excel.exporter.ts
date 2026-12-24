import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { TimetableGridCell } from '@slotly/ops';
import type { ITimetableWorkbookExporter } from '../../application/interfaces/timetables.ports.js';

export interface TimetableWorkbookInput {
  projectName: string;
  versionNumber: number;
  cells: TimetableGridCell[];
  sectionNames: Map<string, string>;
  subjectNames: Map<string, string>;
  facultyNames: Map<string, string>;
  roomNames: Map<string, string>;
}

@Injectable()
export class ExcelTimetableExporter implements ITimetableWorkbookExporter {
  exportWorkbook(input: TimetableWorkbookInput) {
    return buildTimetableWorkbookBuffer(input);
  }
}

export async function buildTimetableWorkbookBuffer(
  input: TimetableWorkbookInput,
): Promise<{ filename: string; buffer: Buffer }> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Timetable');
  ws.addRow(['Section', 'Day', 'Period', 'Subject', 'Faculty', 'Room', 'Locked']);

  for (const c of input.cells) {
    ws.addRow([
      input.sectionNames.get(c.sectionId) ?? c.sectionId,
      c.day,
      c.period,
      input.subjectNames.get(c.subjectId) ?? c.subjectId,
      input.facultyNames.get(c.facultyId) ?? c.facultyId,
      input.roomNames.get(c.roomId) ?? c.roomId,
      c.locked ? 'Yes' : 'No',
    ]);
  }

  const arr = await wb.xlsx.writeBuffer();
  return {
    filename: `${input.projectName.replace(/[^a-z0-9]/gi, '_')}_v${input.versionNumber}.xlsx`,
    buffer: Buffer.from(arr),
  };
}
