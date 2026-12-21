import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <RoleGroupGuard allowedRoles={['SUPER_ADMIN']}>{children}</RoleGroupGuard>;
}
