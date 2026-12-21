import type { Role } from '@slotly/contracts';
import { routes } from './routes';

export interface NavSubItem {
  readonly label: string;
  readonly description: string;
  readonly href: string;
}

export interface NavEntry {
  readonly label: string;
  readonly href?: string;
  readonly items?: readonly NavSubItem[];
}

export const DESIGNER_NAV: readonly NavEntry[] = [
  { label: 'Dashboard', href: routes.dashboard() },
  {
    label: 'Setup',
    items: [
      {
        label: 'Institution Setup Wizard',
        description: 'Identity, structure, defaults, and first project.',
        href: routes.setup(),
      },
      {
        label: 'Institution Structure',
        description: 'Academic hierarchy, working days, periods, and breaks.',
        href: routes.setupStructure(),
      },
      {
        label: 'Resource Library',
        description: 'Faculty, subjects, rooms, and unavailability.',
        href: routes.resources(),
      },
      {
        label: 'CSV Import',
        description: 'Bulk import faculty, subjects, and rooms.',
        href: routes.resourceImport(),
      },
    ],
  },
  {
    label: 'Timetables',
    items: [
      {
        label: 'Projects',
        description: 'Create and manage timetable projects.',
        href: routes.projects(),
      },
      {
        label: 'Templates',
        description: 'Reusable Blueprint templates and defaults.',
        href: routes.templates(),
      },
    ],
  },
  { label: 'Analytics', href: routes.analytics() },
  {
    label: 'Manage',
    items: [
      {
        label: 'People & Invitations',
        description: 'Invite Designers, Faculty, Students, and Viewers.',
        href: routes.managePeople(),
      },
      {
        label: 'Roles & Permissions',
        description: 'Inspect the read-only CASL permission matrix.',
        href: routes.manageRoles(),
      },
      {
        label: 'Audit Log',
        description: 'Inspect institution configuration and publish events.',
        href: routes.manageAudit(),
      },
      {
        label: 'Institution Settings',
        description: 'Manage identity, ownership transfer, backup, and deletion.',
        href: routes.settingsInstitution(),
      },
    ],
  },
];

export const NAV_BY_ROLE: Record<Role, readonly NavEntry[]> = {
  DESIGNER: DESIGNER_NAV,
  FACULTY: [
    { label: 'Home', href: routes.facultyHome() },
    { label: 'My timetable', href: `${routes.facultyHome()}#timetable` },
    { label: 'Availability', href: routes.availability() },
  ],
  STUDENT: [
    { label: 'Home', href: routes.studentHome() },
    { label: 'My timetable', href: `${routes.studentHome()}#timetable` },
    { label: 'Subjects', href: `${routes.studentHome()}#subjects` },
  ],
  VIEWER: [
    { label: 'Browse', href: routes.viewerHome() },
    { label: 'Export', href: `${routes.viewerHome()}#export` },
  ],
  SUPER_ADMIN: [
    { label: 'Overview', href: routes.adminOverview() },
    { label: 'Institutions', href: routes.adminInstitutions() },
    { label: 'Usage', href: routes.adminUsage() },
    { label: 'Audit log', href: routes.adminAudit() },
    { label: 'Support', href: routes.adminSupport() },
  ],
};
