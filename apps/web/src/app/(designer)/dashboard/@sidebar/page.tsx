import Link from 'next/link';
import { routes } from '@/config/routes';

export default function DashboardSidebarSlot() {
  return (
    <aside
      aria-label="Quick actions"
      className="rounded-xl border border-white/10 bg-[#0d0d10] p-4"
    >
      <span className="mono-label block text-[10px] text-zinc-400">QUICK ACTIONS</span>
      <div className="mt-3 flex flex-col gap-2 text-xs">
        <Link
          href={routes.projectNew()}
          className="rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-zinc-200 hover:border-white/30 hover:text-white"
        >
          + New timetable project
        </Link>
        <Link
          href={routes.resourceNew()}
          className="rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-zinc-200 hover:border-white/30 hover:text-white"
        >
          + Add faculty, subject, or room
        </Link>
        <Link
          href={routes.setupStructure()}
          className="rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-zinc-200 hover:border-white/30 hover:text-white"
        >
          Edit institution structure
        </Link>
      </div>
    </aside>
  );
}
