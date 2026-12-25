import type { Role } from '@slotly/contracts';
import { cn } from '@/shared/lib/cn';

const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  DESIGNER: 'Designer',
  FACULTY: 'Faculty',
  STUDENT: 'Student',
  VIEWER: 'Viewer',
};

export function RoleChip({ role, className }: { role: Role; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-zinc-300',
        className,
      )}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}
