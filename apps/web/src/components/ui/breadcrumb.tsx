import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumb({
  items,
  className,
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center gap-1.5 text-xs', className)}>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={item.label} className="inline-flex items-center gap-1.5">
            {idx > 0 ? <ChevronRight className="h-3.5 w-3.5 text-zinc-500" /> : null}
            {item.href && !isLast ? (
              <Link href={item.href} className="text-zinc-400 hover:text-zinc-100">
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? 'text-zinc-100' : 'text-zinc-400'}>{item.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
