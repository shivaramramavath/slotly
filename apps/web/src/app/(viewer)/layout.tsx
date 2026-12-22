import { requireRole } from '@/shared/layout/require-role';
import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default async function ViewerLayout({ children }: { children: React.ReactNode }) {
  await requireRole(['VIEWER']);
  return <RoleGroupGuard allowedRoles={['VIEWER']}>{children}</RoleGroupGuard>;
}
