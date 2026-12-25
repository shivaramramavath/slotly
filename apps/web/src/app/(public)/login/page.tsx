'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthShell } from '@/features/auth';
import { Button } from '@/components/ui/button';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { buildGoogleStartUrl, GOOGLE_ERROR_MESSAGES } from '@/features/auth/api/auth.api';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthError = searchParams.get('error');
  const reason = searchParams.get('reason');
  const nextRaw = searchParams.get('next');
  const safeNext =
    nextRaw && nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/dashboard';
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [totpCode, setTotpCode] = React.useState('');
  const [rememberMe, setRememberMe] = React.useState(true);
  const [needsTotp, setNeedsTotp] = React.useState(false);
  const [error, setError] = React.useState<string | null>(
    oauthError ? (GOOGLE_ERROR_MESSAGES[oauthError] ?? 'Sign-in failed. Please try again.') : null,
  );
  const [canRetry, setCanRetry] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  async function submitLogin() {
    setError(null);
    setCanRetry(false);
    setLoading(true);
    try {
      const res = await apiFetch<{
        needsInstitutionChoice: boolean;
        needsVerification: boolean;
      }>('/auth/login', {
        method: 'POST',
        body: {
          email,
          password,
          rememberMe,
          ...(needsTotp && totpCode ? { totpCode } : {}),
        },
      });
      if (res.needsVerification) {
        router.push('/verify-email');
      } else if (res.needsInstitutionChoice) {
        router.push('/switch-institution');
      } else {
        router.push(safeNext);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'TOTP_REQUIRED') {
          setNeedsTotp(true);
          setError('Enter your 6-digit two-factor authentication code.');
        } else if (err.code === 'EMAIL_NOT_VERIFIED') {
          router.push(`/verify-email?email=${encodeURIComponent(email)}`);
        } else if (err.code === 'ACCOUNT_SUSPENDED') {
          router.push('/account-status?state=suspended');
        } else if (err.code === 'ACCOUNT_DEACTIVATED') {
          router.push('/account-status?state=deactivated');
        } else if (err.code === 'RATE_LIMITED') {
          setError('Too many login attempts. Please wait a few minutes and try again.');
        } else if (err.code === 'INVALID_CREDENTIALS') {
          setError('Invalid email or password.');
        } else if (err.status >= 500 || err.code === 'INTERNAL_ERROR') {
          setError(`Unable to log in right now. (Ref: ${err.requestId})`);
          setCanRetry(true);
        } else {
          setError(err.message);
        }
      } else {
        setError('Unable to reach the server. Please check your connection and try again.');
        setCanRetry(true);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitLogin();
  }

  return (
    <AuthShell
      rightAction={
        <span>
          New to Slotly?{' '}
          <Link href="/signup" className="text-zinc-200 hover:underline">
            Sign up
          </Link>
        </span>
      }
    >
      <div className="grid w-full max-w-4xl items-center gap-12 md:grid-cols-2">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <p className="mono-label">LOG IN</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-100">
              Welcome back
            </h1>
            <p className="mt-1 text-sm text-zinc-400">Continue to your institution workspace.</p>
          </div>

          {reason === 'session_expired' ? (
            <div
              role="status"
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
            >
              Your session expired. Sign in again to continue where you left off.
            </div>
          ) : null}

          <Button
            variant="secondary"
            className="w-full"
            type="button"
            onClick={() => {
              window.location.href = buildGoogleStartUrl('login');
            }}
          >
            Continue with Google
          </Button>

          <FormField id="login-email" label="EMAIL">
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@institute.edu"
              className={inputClassName}
            />
          </FormField>

          <FormField id="login-password" label="PASSWORD">
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className={inputClassName}
            />
          </FormField>

          {needsTotp ? (
            <FormField id="login-totp" label="TWO-FACTOR CODE">
              <input
                id="login-totp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                className={inputClassName}
              />
            </FormField>
          ) : null}

          {error ? (
            <div role="alert" className="flex items-center justify-between gap-2 text-xs text-red-400">
              <span>{error}</span>
              {canRetry ? (
                <button
                  type="button"
                  onClick={() => void submitLogin()}
                  className="underline hover:text-red-300"
                >
                  Retry
                </button>
              ) : null}
            </div>
          ) : null}

          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-950"
            />
            <span>Keep me signed in for 30 days</span>
          </label>

          <div className="flex items-center justify-between pt-2">
            <Link href="/forgot-password" className="text-xs text-zinc-400 hover:text-zinc-200">
              Forgot password?
            </Link>
            <Button type="submit" variant="primary" disabled={loading}>
              {loading ? 'Logging in...' : 'Log in'}
            </Button>
          </div>
        </form>

        <div className="hidden space-y-3 md:block">
          <p className="mono-label">INTERACTIVE TIMETABLE PLATFORM</p>
          <h2 className="text-4xl font-semibold leading-tight tracking-tight text-zinc-100">
            Design the blueprint. Generate the timetable.
          </h2>
          <p className="text-sm text-zinc-400">
            Configure resources, validate, and let the solver handle the clashes.
          </p>
        </div>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={null}>
      <LoginPageInner />
    </React.Suspense>
  );
}
