import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ApiClientError, apiFetch, createHttpClient } from './http-client';

const BASE = 'http://api.slotly.test';
let refreshCalls = 0;
let protectedAttempts = 0;
let flakyAttempts = 0;
let capturedIdemKey: string | undefined;

const server = setupServer(
  http.post(`${BASE}/auth/refresh`, () => {
    refreshCalls += 1;
    return HttpResponse.json({ ok: true });
  }),
  http.get(`${BASE}/protected`, () => {
    protectedAttempts += 1;
    if (protectedAttempts <= 2) {
      return HttpResponse.json(
        { code: 'UNAUTHORIZED', message: 'Expired', requestId: 'req_exp' },
        { status: 401 },
      );
    }
    return HttpResponse.json({ ok: true });
  }),
  http.get(`${BASE}/flaky`, () => {
    flakyAttempts += 1;
    if (flakyAttempts === 1) {
      return HttpResponse.json({ message: 'Bad Gateway' }, { status: 502 });
    }
    return HttpResponse.json({ recovered: true });
  }),
  http.post(`${BASE}/items`, ({ request }) => {
    capturedIdemKey = request.headers.get('Idempotency-Key') ?? undefined;
    return HttpResponse.json({ created: true }, { status: 201 });
  }),
  http.get(`${BASE}/typed-error`, () => {
    return HttpResponse.json(
      { code: 'FORBIDDEN', message: 'No access', requestId: 'req_403' },
      { status: 403 },
    );
  }),
);

beforeAll(() => server.listen());
afterEach(() => {
  server.resetHandlers();
  refreshCalls = 0;
  protectedAttempts = 0;
  flakyAttempts = 0;
  capturedIdemKey = undefined;
});
afterAll(() => server.close());

describe('axios shared/api http-client (MSW)', () => {
  it('queues concurrent 401s behind a single refresh and retries once', async () => {
    const client = createHttpClient(BASE);
    const [a, b] = await Promise.all([
      client.get('/protected').then((r) => r.data),
      client.get('/protected').then((r) => r.data),
    ]);
    expect(refreshCalls).toBe(1);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
  });

  it('retries safe GET on 502 and attaches Idempotency-Key on mutations', async () => {
    const flaky = await apiFetch<{ recovered: boolean }>('/flaky', {}, BASE);
    expect(flaky.recovered).toBe(true);
    expect(flakyAttempts).toBe(2);

    await apiFetch('/items', { method: 'POST', body: { name: 'X' } }, BASE);
    expect(capturedIdemKey).toBeTruthy();
  });

  it('maps API errors into typed ApiClientError with requestId', async () => {
    await expect(apiFetch('/typed-error', {}, BASE)).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 403,
      code: 'FORBIDDEN',
      requestId: 'req_403',
    } satisfies Partial<ApiClientError>);
  });
});
