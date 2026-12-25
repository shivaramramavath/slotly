import { requireRole } from '@/shared/layout/require-role';
import { RoleGroupGuard } from '@/shared/layout/role-guard';

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  await requireRole(['DESIGNER']);
  return <RoleGroupGuard allowedRoles={['DESIGNER']}>{children}</RoleGroupGuard>;
}
