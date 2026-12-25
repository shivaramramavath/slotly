import { describe, expect, it, vi } from 'vitest';
import { mergeSetCookiesIntoHeader, refreshWithCookies } from './middleware';

describe('middleware session refresh helpers', () => {
  it('merges rotated Set-Cookie values into an existing Cookie header', () => {
    const merged = mergeSetCookiesIntoHeader('slotly_refresh=old_ref; theme=dark', [
      'slotly_access=new_acc; Path=/; HttpOnly; Max-Age=900',
      'slotly_refresh=new_ref; Path=/; HttpOnly; Max-Age=2592000',
      'slotly_csrf=new_csrf; Path=/',
    ]);
    expect(merged).toContain('theme=dark');
    expect(merged).toContain('slotly_access=new_acc');
    expect(merged).toContain('slotly_refresh=new_ref');
    expect(merged).toContain('slotly_csrf=new_csrf');
  });

  it('refreshes when slotly_access is missing and slotly_refresh is present', async () => {
    const headers = new Headers();
    headers.append('set-cookie', 'slotly_access=fresh_access; Path=/; HttpOnly');
    headers.append('set-cookie', 'slotly_refresh=fresh_refresh; Path=/; HttpOnly');

    const mockFetch = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers }));
    const res = await refreshWithCookies('slotly_refresh=old_ref', 'http://localhost:3001', 2000, mockFetch);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(res?.cookieHeader).toContain('slotly_access=fresh_access');
    expect(res?.cookieHeader).toContain('slotly_refresh=fresh_refresh');
    expect(res?.setCookies.length).toBe(2);
  });
});
