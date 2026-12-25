import * as React from 'react';
import { cn } from '@/shared/lib/cn';

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl border border-white/10 bg-slotly-surface text-zinc-100',
        className,
      )}
      {...props}
    />
  );
}

export interface CardHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
}

export function CardHeader({ className, title, subtitle, children, ...props }: CardHeaderProps) {
  return (
    <div className={cn('border-b border-white/10 px-5 py-4', className)} {...props}>
      {title ? <h3 className="text-sm font-semibold text-zinc-100">{title}</h3> : null}
      {subtitle ? <p className="mt-1 text-xs text-zinc-400">{subtitle}</p> : null}
      {children}
    </div>
  );
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex items-center justify-end gap-3 border-t border-white/10 px-5 py-4', className)}
      {...props}
    />
  );
}
