import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default function FacultyLayout({ children }: { children: React.ReactNode }) {
  return <RoleGroupGuard allowedRoles={['FACULTY']}>{children}</RoleGroupGuard>;
}
