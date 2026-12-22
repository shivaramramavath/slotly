import Link from 'next/link';
import { routes } from '@/config/routes';
import { serverApiFetch } from '@/shared/api/server-fetch';

interface DashSummary {
  counts?: { faculty: number; subjects: number; rooms: number; sections: number };
}

export default async function DashboardWidgetsSlot() {
  const summary = await serverApiFetch<DashSummary>('/analytics/dashboard');
  if (!summary?.counts) return null;

  return (
    <section
      aria-label="Quick resource summary"
      className="rounded-xl border border-white/10 bg-[#0d0d10] p-4"
    >
      <div className="flex items-center justify-between">
        <span className="mono-label text-[10px] text-zinc-400">INSTITUTION RESOURCES</span>
        <Link href={routes.resources()} className="text-xs text-zinc-300 hover:text-white">
          Manage →
        </Link>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2 text-center">
        {[
          { label: 'Faculty', value: summary.counts.faculty },
          { label: 'Subjects', value: summary.counts.subjects },
          { label: 'Rooms', value: summary.counts.rooms },
          { label: 'Sections', value: summary.counts.sections },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-white/10 bg-zinc-950 p-2.5">
            <div className="font-mono text-base font-semibold text-zinc-100">{item.value}</div>
            <div className="text-[11px] text-zinc-400">{item.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
