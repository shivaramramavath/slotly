'use client';

import * as React from 'react';
import type { MeResponse } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/shared/api/api-client';

export default function ProfileSettingsPage() {
  const { pushToast } = useToast();
  const [me, setMe] = React.useState<MeResponse | null>(null);
  const [fullName, setFullName] = React.useState('');
  const [locale, setLocale] = React.useState('en-IN');
  const [timezone, setTimezone] = React.useState('Asia/Kolkata');

  React.useEffect(() => {
    apiFetch<MeResponse>('/me')
      .then((res) => {
        setMe(res);
        setFullName(res.user.fullName);
        setLocale(res.user.locale);
        setTimezone(res.user.timezone);
      })
      .catch(() => undefined);
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/settings/profile', {
      method: 'PATCH',
      body: { fullName, locale, timezone },
    });
    pushToast('Profile updated', 'success');
  }

  return (
    <div className="min-h-screen">
      <TopNav role={me?.activeRole ?? 'DESIGNER'} userName={me?.user.fullName ?? 'User'} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="PERSONAL SETTINGS"
          title="Profile"
          description="Manage your name, language, and timezone."
        />
        <Card>
          <CardContent className="p-6">
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <FormField id="prof-name" label="FULL NAME">
                <input
                  id="prof-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClassName}
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="prof-locale" label="LANGUAGE">
                  <input
                    id="prof-locale"
                    value={locale}
                    onChange={(e) => setLocale(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="prof-tz" label="TIMEZONE">
                  <input
                    id="prof-tz"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
              </div>
              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary">
                  Save profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
