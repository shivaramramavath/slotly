import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export const dynamic = 'force-static';

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <main className="mx-auto max-w-4xl px-4 py-20 sm:px-6">
        <Card>
          <CardContent className="space-y-4 p-8">
            <span className="mono-label">SLOTLY · ACADEMIC TIMETABLING</span>
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-100">
              Constraint-driven timetabling for schools and colleges
            </h1>
            <p className="text-sm text-zinc-400">
              Configure your institution structure, validate a Blueprint, generate conflict-free
              timetable alternatives, and publish directly to faculty, students, and viewers.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/login">
                <Button variant="primary">Sign in</Button>
              </Link>
              <Link href="/signup">
                <Button variant="secondary">Create institution</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
