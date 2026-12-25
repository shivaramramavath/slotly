import { cn } from '@/shared/lib/cn';

export function Avatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <span
      aria-label={name}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-zinc-900 font-mono text-xs font-medium text-zinc-200',
        className,
      )}
    >
      {initials || '?'}
    </span>
  );
}
