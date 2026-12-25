'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthShell } from '@/features/auth';
import { FormSkeleton } from '@/shared/ui/skeletons';
import { Button } from '@/components/ui/button';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';
import { cn } from '@/shared/lib/cn';

function ResetPasswordInner() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token') ?? '';

  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const hasLen = newPassword.length >= 8;
  const hasNum = /\d/.test(newPassword);
  const matches = newPassword.length > 0 && newPassword === confirmPassword;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword, confirmPassword },
      });
      router.push('/login');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="w-full max-w-md space-y-4">
      <div>
        <p className="mono-label">RESET PASSWORD</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-100">
          Set a new password
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Choose a password you have not used before.
        </p>
      </div>

      <FormField id="new-pass" label="NEW PASSWORD">
        <input
          id="new-pass"
          type="password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="New password"
          className={inputClassName}
        />
      </FormField>

      <FormField id="confirm-pass" label="CONFIRM PASSWORD">
        <input
          id="confirm-pass"
          type="password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Repeat password"
          className={inputClassName}
        />
      </FormField>

      <ul className="space-y-1.5 text-xs">
        {[
          { ok: hasLen, label: 'At least 8 characters' },
          { ok: hasNum, label: 'Includes a number' },
          { ok: matches, label: 'Passwords match' },
        ].map((rule) => (
          <li key={rule.label} className="flex items-center gap-2 text-zinc-300">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                rule.ok ? 'bg-emerald-400' : 'bg-zinc-600',
              )}
            />
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>

      {error ? (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        className="w-full"
        disabled={loading || !hasLen || !hasNum || !matches}
      >
        {loading ? 'Resetting...' : 'Reset password'}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      rightAction={
        <Link href="/login" className="text-zinc-300 hover:text-white">
          Back to log in
        </Link>
      }
    >
      <React.Suspense fallback={<FormSkeleton fields={2} />}>
        <ResetPasswordInner />
      </React.Suspense>
    </AuthShell>
  );
}
