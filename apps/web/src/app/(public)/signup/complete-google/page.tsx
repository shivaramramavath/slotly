'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { completeGoogleSignup } from '@/features/auth/api/auth.api';
import { ApiClientError } from '@/lib/api-client';

function CompleteGoogleInner() {
  const router = useRouter();
  const params = useSearchParams();
  const pendingToken = params.get('token') ?? '';

  const [institutionName, setInstitutionName] = React.useState('');
  const [acceptTerms, setAcceptTerms] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingToken) {
      setError('Missing signup session. Please start again.');
      return;
    }
    if (!acceptTerms) {
      setError('You must agree to the terms and privacy policy.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await completeGoogleSignup({ pendingToken, institutionName, acceptTerms: true });
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to complete signup.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      rightAction={
        <Link href="/login" className="text-zinc-200 hover:underline">
          Back to log in
        </Link>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="w-full max-w-md space-y-4">
        <div>
          <p className="mono-label">GOOGLE SIGN UP</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-100">
            Name your institution
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Your Google email is verified. Create your institution workspace to continue as its
            Designer.
          </p>
        </div>

        <FormField id="google-inst" label="INSTITUTION NAME">
          <input
            id="google-inst"
            required
            minLength={2}
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            placeholder="e.g. Aditya Institute of Technology"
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
          {loading ? 'Creating workspace...' : 'Create workspace'}
        </Button>
      </form>
    </AuthShell>
  );
}

export default function CompleteGoogleSignupPage() {
  return (
    <React.Suspense fallback={null}>
      <CompleteGoogleInner />
    </React.Suspense>
  );
}
