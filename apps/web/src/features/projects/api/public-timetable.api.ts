import { apiFetch } from '@/shared/api/http-client';

export interface PublicTimetableDto {
  projectName: string;
  term: string;
  versionLabel: string;
  versionNumber: number;
  cells: Array<{
    sectionId: string;
    day: string;
    period: number;
    subjectId: string;
    facultyId: string;
    roomId: string;
  }>;
}

export async function fetchPublicTimetable(token: string): Promise<PublicTimetableDto> {
  return apiFetch<PublicTimetableDto>(`/public/timetables/${encodeURIComponent(token)}`);
}
