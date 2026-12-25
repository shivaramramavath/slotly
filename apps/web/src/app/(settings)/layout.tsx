import { requireRole } from '@/shared/layout/require-role';

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireRole(['SUPER_ADMIN', 'DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER']);
  return <>{children}</>;
}
