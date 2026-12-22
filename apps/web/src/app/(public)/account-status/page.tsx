'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AuthShell } from '@/components/auth/auth-shell';
import { CardSkeleton } from '@/shared/ui/skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StatusChip } from '@/components/ui/status-chip';

function AccountStatusInner() {
  const params = useSearchParams();
  const state = params.get('state') ?? 'all';

  return (
    <div className="w-full max-w-xl space-y-5">
      <div>
        <p className="mono-label">ACCOUNT STATUS</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-100">
          Access blocked
        </h1>
      </div>

      {(state === 'suspended' || state === 'all') && (
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-100">Your account is suspended</h2>
              <StatusChip tone="error" label="Suspended" />
            </div>
            <p className="text-sm text-zinc-400">
              Your account or institution is currently suspended. You cannot open timetables until
              it is reactivated.
            </p>
            <div className="flex gap-2">
              <a href="mailto:support@slotly.app">
                <Button variant="primary">Contact support</Button>
              </a>
              <Link href="/login">
                <Button variant="secondary">Back to log in</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {(state === 'deactivated' || state === 'all') && (
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-100">This account is deactivated</h2>
              <StatusChip tone="neutral" label="Deactivated" />
            </div>
            <p className="text-sm text-zinc-400">
              Your Designer turned off this account. Ask them to reactivate it.
            </p>
            <Link href="/login">
              <Button variant="secondary">Back to log in</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {(state === 'not_verified' || state === 'all') && (
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-100">
                Verify your email to continue
              </h2>
              <StatusChip tone="warning" label="Not verified" />
            </div>
            <p className="text-sm text-zinc-400">
              We sent a verification link to your email. Open it to activate your account.
            </p>
            <div className="flex gap-2">
              <Link href="/verify-email">
                <Button variant="primary">Resend email</Button>
              </Link>
              <Link href="/verify-email">
                <Button variant="secondary">Change email</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function AccountStatusPage() {
  return (
    <AuthShell
      rightAction={
        <Link href="/login" className="text-zinc-300 hover:text-white">
          Log in
        </Link>
      }
    >
      <React.Suspense fallback={<CardSkeleton rows={3} />}>
        <AccountStatusInner />
      </React.Suspense>
    </AuthShell>
  );
}
