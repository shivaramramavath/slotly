import { requireRole } from '@/shared/layout/require-role';
import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole(['SUPER_ADMIN']);
  return <RoleGroupGuard allowedRoles={['SUPER_ADMIN']}>{children}</RoleGroupGuard>;
}
