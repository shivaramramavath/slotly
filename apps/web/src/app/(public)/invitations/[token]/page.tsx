'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { InvitationInspectState, Role } from '@slotly/contracts';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiClientError, apiFetch } from '@/lib/api-client';

interface InspectResponse {
  state: InvitationInspectState;
  invitation?: {
    institutionName: string;
    invitedByName: string;
    role: Role;
    email: string;
    expiresAt: string;
    acceptedAt?: string;
  };
}

const ROLE_HOME: Record<Role, string> = {
  DESIGNER: '/dashboard',
  FACULTY: '/faculty',
  STUDENT: '/student',
  VIEWER: '/viewer',
  SUPER_ADMIN: '/admin',
};

export default function InvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params.token;

  const [data, setData] = React.useState<InspectResponse | null>(null);
  const [fullName, setFullName] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [acceptedRole, setAcceptedRole] = React.useState<Role | null>(null);

  React.useEffect(() => {
    apiFetch<InspectResponse>(`/invitations/${encodeURIComponent(token)}`)
      .then(setData)
      .catch(() => setData({ state: 'invalid' }));
  }, [token]);

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ institutionId: string; role: Role }>('/invitations/accept', {
        method: 'POST',
        body: { token, fullName, password },
      });
      setAcceptedRole(res.role);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to accept invitation.');
    } finally {
      setSubmitting(false);
    }
  }

  const inv = data?.invitation;

  return (
    <AuthShell
      rightAction={
        <span>
          Already accepted?{' '}
          <Link href="/login" className="text-zinc-200 hover:underline">
            Log in
          </Link>
        </span>
      }
    >
      {!data ? (
        <p className="text-sm text-zinc-400">Checking invitation...</p>
      ) : acceptedRole ? (
        <Card className="w-full max-w-md">
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-semibold text-zinc-100">
                Welcome to {inv?.institutionName ?? 'Slotly'}
              </h1>
              <StatusChip tone="success" label="Accepted" />
            </div>
            <p className="text-sm text-zinc-400">
              You joined as {acceptedRole}. We are taking you to your workspace.
            </p>
            <Button
              variant="primary"
              className="w-full"
              onClick={() => router.push(ROLE_HOME[acceptedRole] ?? '/dashboard')}
            >
              Go to dashboard
            </Button>
          </CardContent>
        </Card>
      ) : data.state !== 'valid' ? (
        <Card className="w-full max-w-md">
          <CardContent className="space-y-4 p-6">
            {data.state === 'expired' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-lg font-semibold text-zinc-100">
                    This invitation has expired
                  </h1>
                  <StatusChip tone="warning" label="Expired" />
                </div>
                <p className="text-sm text-zinc-400">
                  Ask {inv?.invitedByName ?? 'your Designer'} for a new invitation.
                </p>
                <div className="flex gap-2">
                  <Link href="/login">
                    <Button variant="primary">Log in</Button>
                  </Link>
                </div>
              </>
            )}
            {data.state === 'accepted' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-lg font-semibold text-zinc-100">
                    Invitation already accepted
                  </h1>
                  <StatusChip tone="success" label="Accepted" />
                </div>
                <p className="text-sm text-zinc-400">
                  This invitation was already used. Log in to open {inv?.institutionName}.
                </p>
                <Link href="/login">
                  <Button variant="primary">Log in</Button>
                </Link>
              </>
            )}
            {data.state === 'revoked' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-lg font-semibold text-zinc-100">
                    This invitation was revoked
                  </h1>
                  <StatusChip tone="error" label="Revoked" />
                </div>
                <p className="text-sm text-zinc-400">
                  {inv?.institutionName ?? 'The institution'} cancelled this invitation. Contact the
                  person who invited you.
                </p>
                <Link href="/login">
                  <Button variant="secondary">Log in</Button>
                </Link>
              </>
            )}
            {data.state === 'invalid' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-lg font-semibold text-zinc-100">
                    We cannot find this invitation
                  </h1>
                  <StatusChip tone="neutral" label="Invalid" />
                </div>
                <p className="text-sm text-zinc-400">
                  The link may be incomplete or wrong. Check the email, or ask for a new invitation.
                </p>
                <Link href="/login">
                  <Button variant="primary">Go to log in</Button>
                </Link>
              </>
            )}
            {data.state === 'email_mismatch' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-lg font-semibold text-zinc-100">
                    Signed in as someone else
                  </h1>
                  <StatusChip tone="warning" label="Email mismatch" />
                </div>
                <p className="text-sm text-zinc-400">
                  This invitation is for {inv?.email}. Log out and sign in with that email.
                </p>
                <Link href="/login">
                  <Button variant="primary">Switch account</Button>
                </Link>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="w-full max-w-md space-y-5">
          <div>
            <p className="mono-label">INVITATION</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-100">
              Join {inv?.institutionName}
            </h1>
          </div>

          <Card>
            <CardContent className="divide-y divide-white/10 p-0 text-sm">
              <div className="flex justify-between px-4 py-3">
                <span className="text-zinc-400">Institution</span>
                <span className="text-zinc-100">{inv?.institutionName}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-zinc-400">Invited by</span>
                <span className="text-zinc-100">{inv?.invitedByName}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-zinc-400">Assigned role</span>
                <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-zinc-100">
                  {inv?.role}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-zinc-400">Invitation email</span>
                <span className="text-zinc-100">{inv?.email}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-zinc-400">Expires</span>
                <span className="text-zinc-100">
                  {inv ? new Date(inv.expiresAt).toLocaleDateString() : ''}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-zinc-400">Invitation status</span>
                <StatusChip tone="success" label="Valid" />
              </div>
            </CardContent>
          </Card>

          <p className="text-xs text-zinc-400">
            The role is set by the person who invited you. You cannot change it.
          </p>

          <form onSubmit={(e) => void handleAccept(e)} className="space-y-4">
            <FormField id="inv-name" label="CONFIRM YOUR NAME">
              <input
                id="inv-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className={inputClassName}
              />
            </FormField>

            <FormField id="inv-password" label="CREATE A PASSWORD">
              <input
                id="inv-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className={inputClassName}
              />
            </FormField>

            {error ? (
              <p role="alert" className="text-xs text-red-400">
                {error}
              </p>
            ) : null}

            <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
              {submitting ? 'Joining...' : 'Accept invitation'}
            </Button>

            <div className="text-center text-xs text-zinc-500">or</div>

            <Button variant="secondary" className="w-full" type="button">
              Continue with Google
            </Button>
          </form>
        </div>
      )}
    </AuthShell>
  );
}
