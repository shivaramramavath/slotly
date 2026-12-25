import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { StatusChip } from '@/components/ui/status-chip';
import { Stepper } from '@/components/ui/stepper';
import { ApiClientError } from '@/shared/api/api-client';
import {
  checkShortCodeAvailability,
  saveWizardDraft,
  submitWizardStep1,
} from '../api/wizard.api';
import {
  defaultDialCodeForTimezone,
  deriveInitialWizardStep,
  splitPhoneWithDialCode,
} from '../model/wizard-helpers';
import { InstitutionTypeSelector } from './institution-type-selector';

const BASE = 'http://localhost:3001';

const server = setupServer(
  http.get(`${BASE}/setup/wizard/check-short-code`, ({ request }) => {
    const url = new URL(request.url);
    const code = (url.searchParams.get('code') ?? '').toUpperCase();
    return HttpResponse.json({ available: code !== 'TAKEN', normalized: code });
  }),
  http.patch(`${BASE}/setup/wizard/draft`, () => {
    return HttpResponse.json({
      progress: {
        profile: 'IN_PROGRESS',
        structure: 'NOT_STARTED',
        resources: 'NOT_STARTED',
        firstProject: 'NOT_STARTED',
        completedAt: null,
        dismissed: false,
        currentStep: 1,
      },
      version: 2,
    });
  }),
  http.post(`${BASE}/setup/wizard/step-1`, () => {
    return HttpResponse.json(
      {
        code: 'SHORT_CODE_TAKEN',
        message: 'This short code is already used by another institution.',
        details: { fieldErrors: { shortCode: ['Already taken'] } },
        requestId: 'req_dup',
      },
      { status: 409 },
    );
  }),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('Setup Wizard helpers & UI components', () => {
  it('derives initial wizard step and phone dial code defaults', () => {
    expect(
      deriveInitialWizardStep({
        profile: 'DONE',
        structure: 'IN_PROGRESS',
        resources: 'NOT_STARTED',
        firstProject: 'NOT_STARTED',
        completedAt: null,
        dismissed: false,
      }),
    ).toBe(2);
    expect(
      deriveInitialWizardStep({
        profile: 'DONE',
        structure: 'DONE',
        resources: 'DONE',
        firstProject: 'DONE',
        completedAt: '2026-12-22T00:00:00.000Z',
        dismissed: false,
      }),
    ).toBe(5);
    expect(defaultDialCodeForTimezone('Asia/Kolkata')).toBe('+91');
    expect(defaultDialCodeForTimezone('America/New_York')).toBe('+1');
    expect(splitPhoneWithDialCode('+91 9876543210', '+91')).toEqual({
      dialCode: '+91',
      localNumber: '9876543210',
    });
  });

  it('renders non-wrapping StatusChip across all states', () => {
    const html = renderToStaticMarkup(
      <>
        <StatusChip tone="success" icon="check" label="Done" />
        <StatusChip tone="info" icon="dot" label="In progress" />
        <StatusChip tone="neutral" icon="hollow" label="Not started" />
        <StatusChip tone="neutral" icon="lock" label="Locked" />
      </>,
    );
    expect(html).toContain('whitespace-nowrap');
    expect(html).toContain('Done');
    expect(html).toContain('In progress');
    expect(html).toContain('Not started');
    expect(html).toContain('Locked');
  });

  it('renders Stepper with clickable completed steps and locked future steps', () => {
    const html = renderToStaticMarkup(
      <Stepper
        eyebrow="SETUP · STEP 2 OF 4"
        steps={[
          { id: '1', title: 'Institution profile', status: 'done', onClick: () => undefined },
          { id: '2', title: 'Academic structure', status: 'in_progress', active: true },
          {
            id: '3',
            title: 'Resources',
            status: 'locked',
            lockedReason: 'Complete Step 2 to unlock',
          },
        ]}
      />,
    );
    expect(html).toContain('SETUP · STEP 2 OF 4');
    expect(html).toContain('<button');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('title="Complete Step 2 to unlock"');
  });

  it('renders InstitutionTypeSelector as accessible radiogroup with 6 types', () => {
    const html = renderToStaticMarkup(
      <InstitutionTypeSelector value="College" onChange={() => undefined} />,
    );
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('role="radio"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('University');
    expect(html).toContain('Coaching Centre');
    expect(html).toContain('Custom');
  });

  it('checks short code, saves draft, and maps 409 conflict via wizard API', async () => {
    const avail = await checkShortCodeAvailability('GIT');
    expect(avail).toEqual({ available: true, normalized: 'GIT' });

    const taken = await checkShortCodeAvailability('TAKEN');
    expect(taken.available).toBe(false);

    const draft = await saveWizardDraft({ currentStep: 1, step1: { name: 'Greenfield' } });
    expect(draft.version).toBe(2);

    await expect(
      submitWizardStep1({
        name: 'Greenfield',
        shortCode: 'TAKEN',
        type: 'College',
        address: 'Main Rd',
        contactEmail: 'admin@git.edu',
        contactPhone: '+919876543210',
      }),
    ).rejects.toThrowError(ApiClientError);
  });
});
