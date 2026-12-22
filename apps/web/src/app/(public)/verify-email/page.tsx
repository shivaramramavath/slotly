'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail } from 'lucide-react';
import { AuthShell } from '@/components/auth/auth-shell';
import { CardSkeleton } from '@/shared/ui/skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { ApiClientError, apiFetch } from '@/lib/api-client';

function VerifyEmailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token');
  const email = params.get('email') ?? 'your email';

  const [cooldown, setCooldown] = React.useState(42);
  const [status, setStatus] = React.useState<'idle' | 'verifying' | 'verified' | 'error'>('idle');
  const [message, setMessage] = React.useState<string | null>(null);
  const [changingEmail, setChangingEmail] = React.useState(false);
  const [newEmail, setNewEmail] = React.useState('');

  React.useEffect(() => {
    if (!token) return;
    setStatus('verifying');
    apiFetch('/auth/verify-email', { method: 'POST', body: { token } })
      .then(async () => {
        setStatus('verified');
        try {
          const wiz = await apiFetch<{ progress?: { completedAt?: string | null } }>('/setup/wizard');
          const nextRoute = wiz?.progress?.completedAt ? '/dashboard' : '/setup';
          setTimeout(() => router.push(nextRoute), 1200);
        } catch {
          setTimeout(() => router.push('/dashboard'), 1200);
        }
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof ApiClientError ? err.message : 'Verification failed.');
      });
  }, [token, router]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function handleResend() {
    setMessage(null);
    try {
      await apiFetch('/auth/resend-verification', { method: 'POST' });
      setCooldown(60);
    } catch (err) {
      setMessage(err instanceof ApiClientError ? err.message : 'Unable to resend email.');
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/auth/change-pending-email', { method: 'POST', body: { newEmail } });
      setChangingEmail(false);
      setCooldown(60);
      setMessage(`Verification link sent to ${newEmail}`);
    } catch (err) {
      setMessage(err instanceof ApiClientError ? err.message : 'Unable to update email.');
    }
  }

  const formattedCooldown = `0:${String(cooldown).padStart(2, '0')}`;

  return (
    <Card className="w-full max-w-md">
      <CardContent className="space-y-4 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-200">
          <Mail className="h-5 w-5" />
        </div>

        {status === 'verifying' ? (
          <p className="text-sm text-zinc-300">Verifying your email...</p>
        ) : status === 'verified' ? (
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-zinc-100">Email verified</h1>
            <p className="text-sm text-emerald-300">Redirecting to your workspace...</p>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-semibold text-zinc-100">Check your inbox</h1>
            <p className="text-sm text-zinc-400">
              We sent a verification link to{' '}
              <span className="font-medium text-zinc-100">{email}</span>
            </p>

            <a href="mailto:" className="block">
              <Button variant="primary" className="w-full">
                Open email app
              </Button>
            </a>

            <div className="space-y-1 pt-2 text-xs text-zinc-400">
              <div>
                Did not get it?{' '}
                {cooldown > 0 ? (
                  <span>Resend in {formattedCooldown}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleResend()}
                    className="text-zinc-200 hover:underline"
                  >
                    Resend email
                  </button>
                )}
              </div>
              <div>
                Wrong email?{' '}
                <button
                  type="button"
                  onClick={() => setChangingEmail((v) => !v)}
                  className="text-zinc-200 hover:underline"
                >
                  Change it
                </button>
              </div>
            </div>

            {changingEmail ? (
              <form onSubmit={(e) => void handleChangeEmail(e)} className="space-y-2 pt-2 text-left">
                <FormField id="pending-email" label="NEW EMAIL">
                  <input
                    id="pending-email"
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="you@institute.edu"
                    className={inputClassName}
                  />
                </FormField>
                <Button type="submit" variant="secondary" size="sm" className="w-full">
                  Update and resend
                </Button>
              </form>
            ) : null}

            {message ? <p className="text-xs text-amber-300">{message}</p> : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  async function handleSignOut() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    window.location.href = '/login';
  }

  return (
    <AuthShell
      rightAction={
        <button type="button" onClick={() => void handleSignOut()} className="hover:text-white">
          Sign out
        </button>
      }
    >
      <React.Suspense fallback={<CardSkeleton rows={3} />}>
        <VerifyEmailInner />
      </React.Suspense>
    </AuthShell>
  );
}
