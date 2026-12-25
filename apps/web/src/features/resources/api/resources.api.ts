import type {
  AvailabilityBulkAction,
  CreateFacultyInput,
  CreateRoomInput,
  CreateSubjectInput,
  ExportResourcesInput,
  FacultyCheckIdResponse,
  QualificationRemovalImpact,
  QualifiedSubjectSummary,
  ResourceKind,
  ResourceListQuery,
  SubjectPickerQuery,
  UnavailableCell,
  UpdateAvailabilityInput,
  UpdateFacultyInput,
  UpdateRoomInput,
  UpdateSubjectInput,
} from '@slotly/contracts';
import { apiFetch } from '@/shared/api/api-client';

export interface ResourceRowDto {
  _id: string;
  kind: ResourceKind;
  name: string;
  v: number;
  facultyId?: string;
  email?: string;
  phone?: string;
  code?: string;
  number?: string;
  building?: string;
  floor?: string;
  department?: string;
  ownerDepartment?: string;
  designation?: string;
  facultyRoom?: string;
  type?: string;
  capacity?: number;
  periodsPerWeek?: number;
  consecutivePeriods?: number;
  sessionsPerWeek?: number;
  requiredRoomType?: string;
  requiredEquipment?: string[];
  minCapacity?: number;
  equipment?: string[];
  qualifiedSubjectIds?: string[];
  eligibleFacultyIds?: string[];
  workload?: { minPeriods?: number; maxPeriods: number; maxConsecutive?: number };
  unavailableCells?: UnavailableCell[];
  fixedForSectionId?: string | null;
  fixedForTerm?: string | null;
  archivedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginatedResourcesDto {
  items: ResourceRowDto[];
  total: number;
  page: number;
  limit: number;
}

export interface ResourceUsageDto {
  current: Array<{ projectId: string; projectName: string; projectStatus: string; periodsPerWeek: number }>;
  historical: Array<{ projectId: string; projectName: string; projectStatus: string; periodsPerWeek: number }>;
}

export interface ResourceChangeNoticeDto {
  projectId: string;
  projectName: string;
  projectStatus: string;
  reason: string;
  updatedAt: string;
}

export const resourcesQueryKeys = {
  all: ['resources'] as const,
  counts: ['resources', 'counts'] as const,
  list: (kind: ResourceKind, query: Partial<ResourceListQuery>) =>
    ['resources', 'list', kind, query] as const,
  detail: (kind: ResourceKind, id: string) => ['resources', 'detail', kind, id] as const,
  usage: (kind: ResourceKind, id: string) => ['resources', 'usage', kind, id] as const,
  changes: ['resources', 'changes'] as const,
};

export function fetchResourceCounts(): Promise<{ faculty: number; subjects: number; rooms: number }> {
  return apiFetch<{ faculty: number; subjects: number; rooms: number }>('/resources/counts');
}

export function fetchResourcesPaged(
  kind: ResourceKind,
  query: Partial<ResourceListQuery>,
): Promise<PaginatedResourcesDto> {
  const qs = new URLSearchParams();
  if (query.search) qs.set('search', query.search);
  if (query.department) qs.set('department', query.department);
  if (query.type) qs.set('type', query.type);
  if (query.building) qs.set('building', query.building);
  if (query.status) qs.set('status', query.status);
  if (query.sortBy) qs.set('sortBy', query.sortBy);
  if (query.sortDir) qs.set('sortDir', query.sortDir);
  if (query.page) qs.set('page', String(query.page));
  if (query.limit) qs.set('limit', String(query.limit));
  return apiFetch<PaginatedResourcesDto>(`/resources/${kind}/paged?${qs.toString()}`);
}

export function fetchResourceById(kind: ResourceKind, id: string): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>(`/resources/${kind}/${id}`);
}

export function fetchResourceUsage(kind: ResourceKind, id: string): Promise<ResourceUsageDto> {
  return apiFetch<ResourceUsageDto>(`/resources/${kind}/${id}/usage`);
}

export function createFaculty(body: CreateFacultyInput): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>('/resources/faculty', { method: 'POST', body });
}

export function updateFaculty(id: string, body: UpdateFacultyInput): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>(`/resources/faculty/${id}`, { method: 'PATCH', body });
}

export function createSubject(body: CreateSubjectInput): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>('/resources/subject', { method: 'POST', body });
}

export function updateSubject(id: string, body: UpdateSubjectInput): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>(`/resources/subject/${id}`, { method: 'PATCH', body });
}

export function duplicateSubject(id: string): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>(`/resources/subject/${id}/duplicate`, { method: 'POST' });
}

export function createRoom(
  body: CreateRoomInput,
): Promise<{ room: ResourceRowDto; warnings: string[] }> {
  return apiFetch<{ room: ResourceRowDto; warnings: string[] }>('/resources/room', {
    method: 'POST',
    body,
  });
}

export function updateRoom(
  id: string,
  body: UpdateRoomInput,
): Promise<{ room: ResourceRowDto; warnings: string[] }> {
  return apiFetch<{ room: ResourceRowDto; warnings: string[] }>(`/resources/room/${id}`, {
    method: 'PATCH',
    body,
  });
}

export function archiveResource(kind: ResourceKind, id: string): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>(`/resources/${kind}/${id}/archive`, { method: 'POST' });
}

export function restoreResource(kind: ResourceKind, id: string): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>(`/resources/${kind}/${id}/restore`, { method: 'POST' });
}

export function hardDeleteResource(kind: ResourceKind, id: string): Promise<{ deleted: boolean }> {
  return apiFetch<{ deleted: boolean }>(`/resources/${kind}/${id}`, { method: 'DELETE' });
}

export function updateResourceAvailability(
  kind: 'faculty' | 'room',
  id: string,
  body: UpdateAvailabilityInput,
): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>(`/resources/${kind}/${id}/availability`, {
    method: 'PUT',
    body,
  });
}

export function bulkResourceAvailability(
  kind: 'faculty' | 'room',
  id: string,
  body: AvailabilityBulkAction,
): Promise<ResourceRowDto> {
  return apiFetch<ResourceRowDto>(`/resources/${kind}/${id}/availability/bulk`, {
    method: 'POST',
    body,
  });
}

export function exportResourcesCsv(body: ExportResourcesInput): Promise<string> {
  return apiFetch<string>('/resources/export', { method: 'POST', body });
}

export function fetchResourceChanges(): Promise<ResourceChangeNoticeDto[]> {
  return apiFetch<ResourceChangeNoticeDto[]>('/resources/changes');
}

export function decideResourceChange(
  projectId: string,
  decision: 'keep' | 'update',
): Promise<{ projectId: string; decision: 'keep' | 'update' }> {
  return apiFetch<{ projectId: string; decision: 'keep' | 'update' }>(
    `/resources/changes/${projectId}/decide`,
    { method: 'POST', body: { decision } },
  );
}

export function checkFacultyId(
  facultyId: string,
  excludeId?: string,
): Promise<FacultyCheckIdResponse> {
  const qs = new URLSearchParams({ facultyId });
  if (excludeId) qs.set('excludeId', excludeId);
  return apiFetch<FacultyCheckIdResponse>(`/resources/faculty/check-id?${qs.toString()}`);
}

export function fetchNextFacultyId(): Promise<{ suggestedId: string }> {
  return apiFetch<{ suggestedId: string }>('/resources/faculty/next-id');
}

export function fetchSubjectsForPicker(
  query: Partial<SubjectPickerQuery>,
): Promise<{ items: QualifiedSubjectSummary[]; total: number; page: number; limit: number }> {
  const qs = new URLSearchParams();
  if (query.search) qs.set('search', query.search);
  if (query.department) qs.set('department', query.department);
  if (query.programScope) qs.set('programScope', query.programScope);
  if (query.semester) qs.set('semester', query.semester);
  if (query.type) qs.set('type', query.type);
  if (query.page) qs.set('page', String(query.page));
  if (query.limit) qs.set('limit', String(query.limit));
  return apiFetch<{ items: QualifiedSubjectSummary[]; total: number; page: number; limit: number }>(
    `/resources/subjects/picker?${qs.toString()}`,
  );
}

export interface FacultyDetailDto extends ResourceRowDto {
  qualifiedSubjects: QualifiedSubjectSummary[];
}

export function fetchFacultyDetail(id: string): Promise<FacultyDetailDto> {
  return apiFetch<FacultyDetailDto>(`/resources/faculty/${id}/detail`);
}

export function fetchQualificationImpact(
  id: string,
  removedSubjectIds: string[],
): Promise<QualificationRemovalImpact> {
  return apiFetch<QualificationRemovalImpact>(`/resources/faculty/${id}/qualification-impact`, {
    method: 'POST',
    body: { removedSubjectIds },
  });
}

export function updateFacultyQualifications(
  id: string,
  qualifiedSubjectIds: string[],
  expectedV?: number,
): Promise<FacultyDetailDto> {
  return apiFetch<FacultyDetailDto>(`/resources/faculty/${id}/qualifications`, {
    method: 'PUT',
    body: { qualifiedSubjectIds, expectedV },
  });
}

export interface InstitutionStructureSummary {
  departments: Array<{ id: string; name: string }>;
  workingDays: string[];
  periods: Array<{ id: string; label: string; isBreak: boolean; durationMinutes: number }>;
  periodDurationMinutes: number;
}

export async function fetchInstitutionStructureSummary(): Promise<InstitutionStructureSummary> {
  const data = await apiFetch<{
    nodes?: Array<{ id: string; level?: string; name: string }>;
    timetableDefaults?: {
      workingDays?: string[];
      periods?: Array<{ id: string; label?: string; name?: string; kind?: string; isBreak?: boolean; durationMinutes?: number }>;
    };
  }>('/structure');

  const departments = (data.nodes ?? [])
    .filter((n) => n.level === 'department')
    .map((n) => ({ id: n.id, name: n.name }));

  const workingDays = data.timetableDefaults?.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const rawPeriods = data.timetableDefaults?.periods ?? [];
  const periods =
    rawPeriods.length > 0
      ? rawPeriods.map((p, idx) => ({
          id: p.id ?? `P${idx + 1}`,
          label: p.label ?? p.name ?? `P${idx + 1}`,
          isBreak: Boolean(p.isBreak || p.kind === 'break' || p.kind === 'lunch'),
          durationMinutes: p.durationMinutes ?? 50,
        }))
      : Array.from({ length: 6 }, (_, i) => ({
          id: `P${i + 1}`,
          label: `P${i + 1}`,
          isBreak: false,
          durationMinutes: 50,
        }));

  const firstTeaching = periods.find((p) => !p.isBreak);
  return {
    departments,
    workingDays,
    periods,
    periodDurationMinutes: firstTeaching?.durationMinutes ?? 50,
  };
}
