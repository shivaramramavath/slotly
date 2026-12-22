import { requireRole } from '@/shared/layout/require-role';
import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default async function FacultyLayout({ children }: { children: React.ReactNode }) {
  await requireRole(['FACULTY']);
  return <RoleGroupGuard allowedRoles={['FACULTY']}>{children}</RoleGroupGuard>;
}
