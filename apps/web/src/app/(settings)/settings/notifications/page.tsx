'use client';

import * as React from 'react';
import type {
  MeResponse,
  NotificationEventKey,
  NotificationPreferences,
} from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/shared/api/api-client';

const EVENT_LABELS: Record<NotificationEventKey, string> = {
  generationFinished: 'Timetable generation finished',
  generationFailed: 'Timetable generation failed',
  timetablePublished: 'Timetable published',
  availabilityRequestUpdated: 'Availability request updated',
  invitationAccepted: 'Invitation accepted',
  securityAlert: 'Security alerts',
};

export default function NotificationSettingsPage() {
  const { pushToast } = useToast();
  const [me, setMe] = React.useState<MeResponse | null>(null);
  const [prefs, setPrefs] = React.useState<NotificationPreferences | null>(null);

  React.useEffect(() => {
    apiFetch<MeResponse>('/me').then(setMe).catch(() => undefined);
    apiFetch<NotificationPreferences>('/settings/notifications')
      .then(setPrefs)
      .catch(() => undefined);
  }, []);

  async function handleSave() {
    if (!prefs) return;
    await apiFetch('/settings/notifications', { method: 'PATCH', body: prefs });
    pushToast('Notification preferences saved', 'success');
  }

  function toggle(key: NotificationEventKey, channel: 'inApp' | 'email') {
    if (!prefs) return;
    const current = prefs.events[key] ?? { inApp: true, email: true };
    setPrefs({
      ...prefs,
      events: {
        ...prefs.events,
        [key]: { ...current, [channel]: !current[channel] },
      },
    });
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role={me?.activeRole ?? 'DESIGNER'} userName={me?.user.fullName ?? 'User'} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="PERSONAL SETTINGS"
          title="Notifications"
          description="Choose which events notify you in-app or by email."
          actions={
            <Button variant="primary" onClick={() => void handleSave()}>
              Save preferences
            </Button>
          }
        />

        {prefs ? (
          <Card>
            <CardContent className="space-y-6 p-6">
              <div className="flex items-center justify-between">
                <span className="mono-label">EMAIL DIGEST FREQUENCY</span>
                <div className="flex gap-2">
                  {(['instant', 'daily', 'weekly'] as const).map((freq) => (
                    <Button
                      key={freq}
                      size="sm"
                      variant={prefs.frequency === freq ? 'primary' : 'secondary'}
                      onClick={() => setPrefs({ ...prefs, frequency: freq })}
                    >
                      {freq}
                    </Button>
                  ))}
                </div>
              </div>

              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="mono-label py-2">Event</th>
                    <th className="mono-label py-2 text-center">In-app</th>
                    <th className="mono-label py-2 text-center">Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(Object.keys(EVENT_LABELS) as NotificationEventKey[]).map((key) => {
                    const row = prefs.events[key] ?? { inApp: true, email: true };
                    return (
                      <tr key={key}>
                        <td className="py-3 text-zinc-200">{EVENT_LABELS[key]}</td>
                        <td className="py-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${EVENT_LABELS[key]} in-app`}
                            checked={row.inApp}
                            onChange={() => toggle(key, 'inApp')}
                            className="h-4 w-4 accent-yellow-400"
                          />
                        </td>
                        <td className="py-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${EVENT_LABELS[key]} email`}
                            checked={row.email}
                            onChange={() => toggle(key, 'email')}
                            className="h-4 w-4 accent-yellow-400"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        ) : null}
      </main>
    </div>
  );
}
