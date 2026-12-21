'use client';

import * as React from 'react';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { apiFetch } from '@/lib/api-client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState('');
  const [sent, setSent] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/auth/forgot-password', { method: 'POST', body: { email } });
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      rightAction={
        <Link href="/login" className="text-zinc-300 hover:text-white">
          Back to log in
        </Link>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="w-full max-w-md space-y-4">
        <div>
          <p className="mono-label">RESET PASSWORD</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-100">
            Forgot your password?
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Enter your email and we will send you a link to set a new one.
          </p>
        </div>

        <FormField id="forgot-email" label="EMAIL">
          <input
            id="forgot-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@institute.edu"
            className={inputClassName}
          />
        </FormField>

        {sent ? (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            If an account exists for {email}, a reset link has been sent.
          </p>
        ) : null}

        <Button type="submit" variant="primary" className="w-full" disabled={loading}>
          {loading ? 'Sending...' : 'Send reset link'}
        </Button>

        <p className="text-center text-xs text-zinc-400">
          Remembered it?{' '}
          <Link href="/login" className="text-zinc-200 hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
