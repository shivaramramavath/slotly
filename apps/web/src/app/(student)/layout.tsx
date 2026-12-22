import { requireRole } from '@/shared/layout/require-role';
import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  await requireRole(['STUDENT']);
  return <RoleGroupGuard allowedRoles={['STUDENT']}>{children}</RoleGroupGuard>;
}
