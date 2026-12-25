import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ApiClientError, apiFetch } from './api-client';

let capturedIdemKey: string | null = null;

const server = setupServer(
  http.post('http://localhost:3001/projects', ({ request }) => {
    capturedIdemKey = request.headers.get('Idempotency-Key');
    return HttpResponse.json(
      {
        code: 'STALE_REV',
        message: 'Version mismatch',
        requestId: 'req_123',
      },
      { status: 409 },
    );
  }),
);

beforeAll(() => server.listen());
afterEach(() => {
  server.resetHandlers();
  capturedIdemKey = null;
});
afterAll(() => server.close());

describe('apiFetch', () => {
  it('attaches Idempotency-Key and maps ErrorResponse', async () => {
    await expect(
      apiFetch(
        '/projects',
        { method: 'POST', body: { name: 'P1' }, idempotencyKey: 'idem_12345678' },
        'http://localhost:3001',
      ),
    ).rejects.toThrowError(ApiClientError);

    expect(capturedIdemKey).toBe('idem_12345678');
  });
});
