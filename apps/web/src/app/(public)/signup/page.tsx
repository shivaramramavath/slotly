'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { buildGoogleStartUrl } from '@/features/auth/api/auth.api';
import { ApiClientError, apiFetch } from '@/lib/api-client';

export default function SignUpPage() {
  const router = useRouter();
  const [fullName, setFullName] = React.useState('');
  const [institutionName, setInstitutionName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [acceptTerms, setAcceptTerms] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch('/auth/signup', {
        method: 'POST',
        body: { fullName, institutionName, email, password, acceptTerms },
      });
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to create account.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      rightAction={
        <span>
          Already have an account?{' '}
          <Link href="/login" className="text-zinc-200 hover:underline">
            Log in
          </Link>
        </span>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="w-full max-w-md space-y-4">
        <div>
          <p className="mono-label">SIGN UP</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-100">
            Create your account
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            You will be the Designer of your institution.
          </p>
        </div>

        <Button
          variant="secondary"
          className="w-full"
          type="button"
          onClick={() => {
            window.location.href = buildGoogleStartUrl('signup');
          }}
        >
          Continue with Google
        </Button>

        <FormField id="signup-name" label="FULL NAME">
          <input
            id="signup-name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your name"
            className={inputClassName}
          />
        </FormField>

        <FormField id="signup-inst" label="INSTITUTION NAME">
          <input
            id="signup-inst"
            required
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            placeholder="e.g. Your institution name"
            className={inputClassName}
          />
        </FormField>

        <FormField id="signup-email" label="WORK EMAIL">
          <input
            id="signup-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@institute.edu"
            className={inputClassName}
          />
        </FormField>

        <FormField id="signup-password" label="PASSWORD">
          <input
            id="signup-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            className={inputClassName}
          />
        </FormField>

        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="h-4 w-4 rounded border-white/20 bg-zinc-900 accent-yellow-400"
          />
          <span>I agree to the terms and privacy policy</span>
        </label>

        {error ? (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        ) : null}

        <Button type="submit" variant="primary" className="w-full" disabled={loading}>
          {loading ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
    </AuthShell>
  );
}
