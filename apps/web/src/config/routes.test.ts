import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectRouteUrls(dir: string, segments: string[] = []): string[] {
  const urls: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry.startsWith('@') || entry.startsWith('(..)')) continue;
      const nextSegs = entry.startsWith('(') && entry.endsWith(')') ? segments : [...segments, entry];
      urls.push(...collectRouteUrls(full, nextSegs));
    } else if (entry === 'page.tsx') {
      urls.push(segments.length === 0 ? '/' : `/${segments.join('/')}`);
    }
  }
  return urls.sort();
}

const EXPECTED_ROUTES = [
  '/',
  '/account-status',
  '/admin',
  '/admin/audit',
  '/admin/institutions',
  '/admin/support',
  '/admin/usage',
  '/analytics',
  '/analytics/reports',
  '/availability',
  '/dashboard',
  '/faculty',
  '/forbidden',
  '/forgot-password',
  '/invitations/[token]',
  '/login',
  '/manage/audit',
  '/manage/people',
  '/manage/roles',
  '/notifications',
  '/projects',
  '/projects/[id]/advanced',
  '/projects/[id]/blueprint',
  '/projects/[id]/canvas',
  '/projects/[id]/compare',
  '/projects/[id]/constraints',
  '/projects/[id]/edit',
  '/projects/[id]/final-validate',
  '/projects/[id]/generate',
  '/projects/[id]/generate/[runId]',
  '/projects/[id]/generate/[runId]/options/[optionId]',
  '/projects/[id]/generate/history',
  '/projects/[id]/generate/history/[runId]',
  '/projects/[id]/validate',
  '/projects/[id]/validate/history',
  '/projects/[id]/versions',
  '/projects/new',
  '/public/[token]',
  '/reset-password',
  '/resources',
  '/resources/[kind]/[id]',
  '/resources/availability',
  '/resources/changes',
  '/resources/import',
  '/resources/new',
  '/settings/institution',
  '/settings/notifications',
  '/settings/profile',
  '/settings/security',
  '/setup',
  '/setup/structure',
  '/signup',
  '/signup/complete-google',
  '/student',
  '/switch-institution',
  '/templates',
  '/verify-email',
  '/viewer',
];

describe('Web App Router URL Snapshot', () => {
  it('preserves all 54 expected URLs across route-group reorganization', () => {
    const appDir = resolve(import.meta.dirname, '../app');
    const actual = collectRouteUrls(appDir);
    expect(actual).toEqual(EXPECTED_ROUTES);
  });
});
