import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default function DesignerLayout({ children }: { children: React.ReactNode }) {
  return <RoleGroupGuard allowedRoles={['DESIGNER']}>{children}</RoleGroupGuard>;
}
