import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default function ViewerLayout({ children }: { children: React.ReactNode }) {
  return <RoleGroupGuard allowedRoles={['VIEWER']}>{children}</RoleGroupGuard>;
}
