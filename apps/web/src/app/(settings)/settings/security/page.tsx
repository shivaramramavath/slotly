'use client';

import * as React from 'react';
import type { MeResponse } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { startGoogleLink, unlinkGoogle } from '@/features/auth/api/auth.api';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';

interface SessionRow {
  id: string;
  userAgent: string;
  ip: string;
  lastSeenAt: string;
  current: boolean;
}

export default function SecuritySettingsPage() {
  const { pushToast } = useToast();
  const [me, setMe] = React.useState<MeResponse | null>(null);
  const [sessions, setSessions] = React.useState<SessionRow[]>([]);
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [totpSecret, setTotpSecret] = React.useState<string | null>(null);
  const [totpCode, setTotpCode] = React.useState('');

  const loadData = React.useCallback(() => {
    apiFetch<MeResponse>('/me').then(setMe).catch(() => undefined);
    apiFetch<{ sessions: SessionRow[] }>('/auth/sessions')
      .then((r) => setSessions(r.sessions))
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/settings/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword, confirmPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      pushToast('Password changed', 'success');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Failed', 'error');
    }
  }

  async function handleStart2fa() {
    const res = await apiFetch<{ secret: string }>('/settings/2fa/setup', { method: 'POST' });
    setTotpSecret(res.secret);
  }

  async function handleEnable2fa(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/settings/2fa/enable', { method: 'POST', body: { code: totpCode } });
    setTotpSecret(null);
    setTotpCode('');
    pushToast('Two-factor authentication enabled', 'success');
    loadData();
  }

  async function handleDisable2fa() {
    await apiFetch('/settings/2fa/disable', { method: 'POST' });
    pushToast('Two-factor authentication disabled', 'warning');
    loadData();
  }

  async function handleRevokeSession(id: string) {
    await apiFetch(`/auth/sessions/${id}`, { method: 'DELETE' });
    loadData();
  }

  async function handleRevokeOthers() {
    await apiFetch('/auth/sessions/revoke-others', { method: 'POST' });
    pushToast('Signed out all other devices', 'success');
    loadData();
  }

  async function handleLinkGoogle() {
    try {
      const { url } = await startGoogleLink();
      window.location.href = url;
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Unable to start Google link', 'error');
    }
  }

  async function handleUnlinkGoogle() {
    try {
      await unlinkGoogle();
      pushToast('Google account disconnected', 'warning');
      loadData();
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Unable to disconnect Google', 'error');
    }
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role={me?.activeRole ?? 'DESIGNER'} userName={me?.user.fullName ?? 'User'} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="PERSONAL SETTINGS"
          title="Security"
          description="Password, two-factor authentication, and active sessions."
        />

        <Card>
          <CardHeader>
            <span className="mono-label">CHANGE PASSWORD</span>
          </CardHeader>
          <CardContent className="p-6">
            <form onSubmit={(e) => void handlePasswordChange(e)} className="space-y-4">
              <FormField id="cur-pw" label="CURRENT PASSWORD">
                <input
                  id="cur-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={inputClassName}
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="new-pw" label="NEW PASSWORD">
                  <input
                    id="new-pw"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="conf-pw" label="CONFIRM PASSWORD">
                  <input
                    id="conf-pw"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
              </div>
              <Button type="submit" variant="primary">
                Update password
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="mono-label">TWO-FACTOR AUTHENTICATION (TOTP)</span>
              <StatusChip
                tone={me?.user.twoFactorEnabled ? 'success' : 'neutral'}
                label={me?.user.twoFactorEnabled ? 'Enabled' : 'Off'}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            {me?.user.twoFactorEnabled ? (
              <Button variant="danger" onClick={() => void handleDisable2fa()}>
                Disable two-factor
              </Button>
            ) : totpSecret ? (
              <form onSubmit={(e) => void handleEnable2fa(e)} className="space-y-3">
                <p className="text-xs text-zinc-400">
                  Add secret <code className="text-zinc-100">{totpSecret}</code> to your
                  authenticator app, then enter the 6-digit code.
                </p>
                <FormField id="totp-verify" label="6-DIGIT CODE">
                  <input
                    id="totp-verify"
                    maxLength={6}
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <Button type="submit" variant="primary">
                  Verify and enable
                </Button>
              </form>
            ) : (
              <Button variant="secondary" onClick={() => void handleStart2fa()}>
                Set up authenticator app
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Google sign-in" />
          <CardContent className="flex items-center justify-between">
            <span className="text-sm text-zinc-300">
              {me?.user.googleLinked
                ? 'Your Google account is connected.'
                : 'Connect your Google account for one-click sign-in.'}
            </span>
            {me?.user.googleLinked ? (
              <Button variant="secondary" onClick={() => void handleUnlinkGoogle()}>
                Disconnect Google
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => void handleLinkGoogle()}>
                Connect Google
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="mono-label">ACTIVE SESSIONS</span>
              <Button size="sm" variant="secondary" onClick={() => void handleRevokeOthers()}>
                Sign out all other devices
              </Button>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-white/10 p-0">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-6 py-4 text-sm">
                <div>
                  <div className="font-medium text-zinc-100">
                    {s.userAgent}{' '}
                    {s.current ? <StatusChip tone="success" label="Current" className="ml-2" /> : null}
                  </div>
                  <div className="text-xs text-zinc-400">
                    IP {s.ip} · Last seen {new Date(s.lastSeenAt).toLocaleString()}
                  </div>
                </div>
                {!s.current ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleRevokeSession(s.id)}
                  >
                    Sign out
                  </Button>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
