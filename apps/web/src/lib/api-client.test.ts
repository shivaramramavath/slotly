import { describe, expect, it, vi } from 'vitest';
import { ApiClientError, apiFetch } from './api-client';

describe('apiFetch', () => {
  it('attaches Idempotency-Key and maps ErrorResponse', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'STALE_REV',
          message: 'Version mismatch',
          requestId: 'req_123',
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', mockFetch);

    await expect(
      apiFetch('/projects', { method: 'POST', body: { name: 'P1' }, idempotencyKey: 'idem_12345678' }, 'http://localhost:3001'),
    ).rejects.toThrowError(ApiClientError);

    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Headers).get('Idempotency-Key')).toBe('idem_12345678');

    vi.unstubAllGlobals();
  });
});
