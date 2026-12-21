import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <RoleGroupGuard allowedRoles={['STUDENT']}>{children}</RoleGroupGuard>;
}
