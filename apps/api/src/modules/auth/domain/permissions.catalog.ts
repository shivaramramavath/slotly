import type { Role } from '@slotly/contracts';

export type Action = 'manage' | 'create' | 'read' | 'update' | 'delete' | 'export' | 'publish';

export type Subject =
  | 'all'
  | 'Institution'
  | 'Structure'
  | 'Resource'
  | 'People'
  | 'Project'
  | 'Blueprint'
  | 'Timetable'
  | 'PublishedTimetable'
  | 'Subject'
  | 'AvailabilityRequest'
  | 'Publishing'
  | 'Analytics'
  | 'AuditLog'
  | 'PlatformOverview'
  | 'PlatformUsage'
  | 'PlatformAudit'
  | 'SupportGrant'
  | 'AccountSettings';

export interface PermissionGrant {
  readonly action: Action;
  readonly subject: Subject;
  readonly inverted?: boolean;
}

export const PERMISSIONS_CATALOG: Record<Role, readonly PermissionGrant[]> = {
  SUPER_ADMIN: [
    { action: 'read', subject: 'PlatformOverview' },
    { action: 'read', subject: 'PlatformUsage' },
    { action: 'read', subject: 'PlatformAudit' },
    { action: 'manage', subject: 'SupportGrant' },
    { action: 'update', subject: 'Institution' },
    { action: 'manage', subject: 'Timetable', inverted: true },
    { action: 'read', subject: 'Timetable', inverted: true },
    { action: 'manage', subject: 'PublishedTimetable', inverted: true },
    { action: 'read', subject: 'PublishedTimetable', inverted: true },
    { action: 'manage', subject: 'Project', inverted: true },
    { action: 'read', subject: 'Project', inverted: true },
    { action: 'manage', subject: 'Blueprint', inverted: true },
    { action: 'read', subject: 'Blueprint', inverted: true },
    { action: 'manage', subject: 'Resource', inverted: true },
    { action: 'read', subject: 'Resource', inverted: true },
    { action: 'manage', subject: 'People', inverted: true },
    { action: 'read', subject: 'People', inverted: true },
  ],
  DESIGNER: [
    { action: 'manage', subject: 'Institution' },
    { action: 'manage', subject: 'Structure' },
    { action: 'manage', subject: 'Resource' },
    { action: 'manage', subject: 'People' },
    { action: 'manage', subject: 'Project' },
    { action: 'manage', subject: 'Blueprint' },
    { action: 'manage', subject: 'Timetable' },
    { action: 'manage', subject: 'PublishedTimetable' },
    { action: 'manage', subject: 'Subject' },
    { action: 'manage', subject: 'AvailabilityRequest' },
    { action: 'manage', subject: 'Publishing' },
    { action: 'publish', subject: 'Publishing' },
    { action: 'read', subject: 'Analytics' },
    { action: 'read', subject: 'AuditLog' },
    { action: 'export', subject: 'PublishedTimetable' },
  ],
  FACULTY: [
    { action: 'read', subject: 'PublishedTimetable' },
    { action: 'read', subject: 'Timetable' },
    { action: 'create', subject: 'AvailabilityRequest' },
    { action: 'read', subject: 'AvailabilityRequest' },
  ],
  STUDENT: [
    { action: 'read', subject: 'PublishedTimetable' },
    { action: 'read', subject: 'Subject' },
  ],
  VIEWER: [
    { action: 'read', subject: 'PublishedTimetable' },
    { action: 'export', subject: 'PublishedTimetable' },
  ],
};

export const MATRIX_ROWS: ReadonlyArray<{ area: string; subject: Subject; action: Action }> = [
  { area: 'Institution settings & ownership', subject: 'Institution', action: 'manage' },
  { area: 'Academic structure & defaults', subject: 'Structure', action: 'manage' },
  { area: 'Faculty, subjects & rooms', subject: 'Resource', action: 'manage' },
  { area: 'People & invitations', subject: 'People', action: 'manage' },
  { area: 'Timetable projects', subject: 'Project', action: 'manage' },
  { area: 'Blueprint editing', subject: 'Blueprint', action: 'manage' },
  { area: 'Timetable draft editing', subject: 'Timetable', action: 'manage' },
  { area: 'Publish timetables', subject: 'Publishing', action: 'manage' },
  { area: 'View published timetables', subject: 'PublishedTimetable', action: 'read' },
  { area: 'Export published timetables', subject: 'PublishedTimetable', action: 'export' },
  { area: 'Availability change requests', subject: 'AvailabilityRequest', action: 'create' },
  { area: 'Analytics & reports', subject: 'Analytics', action: 'read' },
  { area: 'Institution audit log', subject: 'AuditLog', action: 'read' },
  { area: 'Platform overview & usage', subject: 'PlatformOverview', action: 'read' },
];
