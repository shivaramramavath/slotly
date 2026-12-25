import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ApiClientError } from '@/shared/api/api-client';
import {
  decideResourceChange,
  duplicateSubject,
  fetchResourceChanges,
  fetchResourcesPaged,
  updateFaculty,
} from './api/resources.api';

const BASE = 'http://localhost:3001';

const server = setupServer(
  http.get(`${BASE}/resources/faculty/paged`, ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') ?? 1);
    return HttpResponse.json({
      items: [
        {
          _id: 'fac_1',
          kind: 'faculty',
          name: 'Dr. Test',
          facultyId: 'FAC-1',
          department: 'CSE',
          v: 1,
        },
      ],
      total: 1,
      page,
      limit: 20,
    });
  }),
  http.patch(`${BASE}/resources/faculty/fac_1`, async ({ request }) => {
    const body = (await request.json()) as { expectedV?: number; name?: string };
    if (body.expectedV !== 1) {
      return HttpResponse.json(
        { code: 'STALE_REV', message: 'Version mismatch', requestId: 'req_stale' },
        { status: 409 },
      );
    }
    return HttpResponse.json({
      _id: 'fac_1',
      kind: 'faculty',
      name: body.name ?? 'Dr. Test',
      v: 2,
    });
  }),
  http.post(`${BASE}/resources/subject/sub_1/duplicate`, () => {
    return HttpResponse.json(
      { _id: 'sub_2', kind: 'subject', name: 'Algorithms (Copy)', code: 'CS201-COPY', v: 1 },
      { status: 201 },
    );
  }),
  http.get(`${BASE}/resources/changes`, () => {
    return HttpResponse.json([
      {
        projectId: 'proj_1',
        projectName: 'Autumn 2026',
        projectStatus: 'DRAFT',
        reason: 'Resource library updated',
        updatedAt: '2026-12-22T00:00:00.000Z',
      },
    ]);
  }),
  http.post(`${BASE}/resources/changes/proj_1/decide`, async ({ request }) => {
    const body = (await request.json()) as { decision: 'keep' | 'update' };
    return HttpResponse.json({ projectId: 'proj_1', decision: body.decision });
  }),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('Resources API client', () => {
  it('fetches paginated resources, updates with CAS, duplicates subject, and decides changes', async () => {
    const paged = await fetchResourcesPaged('faculty', { page: 1, limit: 20, status: 'active' });
    expect(paged.total).toBe(1);
    expect(paged.items[0]?.facultyId).toBe('FAC-1');

    const updated = await updateFaculty('fac_1', { name: 'Dr. Updated', expectedV: 1 });
    expect(updated.v).toBe(2);

    await expect(
      updateFaculty('fac_1', { name: 'Stale', expectedV: 99 }),
    ).rejects.toThrowError(ApiClientError);

    const dup = await duplicateSubject('sub_1');
    expect(dup.code).toBe('CS201-COPY');

    const changes = await fetchResourceChanges();
    expect(changes).toHaveLength(1);

    const decided = await decideResourceChange('proj_1', 'update');
    expect(decided.decision).toBe('update');
  });
});
