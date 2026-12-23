// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { setAccessToken, getSessionUser, clearAccessToken, loadPermissions } from '../src/lib/auth';

const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const me = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

afterEach(() => {
  clearAccessToken();
  vi.unstubAllGlobals();
});

describe('City Help permissions join the session roles (#41)', () => {
  it('adds the permissions /api/v1/auth/me returns to the roles', async () => {
    setAccessToken(jwt({ realm_access: { roles: ['jbiocc_supervisor'] } }), 300);
    const fetchMock = me({ permissions: ['help:tickets:review'] });
    vi.stubGlobal('fetch', fetchMock);
    await loadPermissions();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/v1/auth/me');
    expect(getSessionUser()?.roles).toEqual(['jbiocc_supervisor', 'help:tickets:review']);
  });

  it('keeps the stored permissions when the call fails, also after a token refresh', async () => {
    setAccessToken(jwt({ realm_access: { roles: ['jbiocc_supervisor'] } }), 300);
    vi.stubGlobal('fetch', me({ permissions: ['help:tickets:dispatch'] }));
    await loadPermissions();
    vi.stubGlobal('fetch', me({ detail: 'down' }, 500));
    await loadPermissions();
    setAccessToken(jwt({ realm_access: { roles: ['jbiocc_supervisor'] } }), 300);
    expect(getSessionUser()?.roles).toContain('help:tickets:dispatch');
  });

  it('does not throw when offline', async () => {
    setAccessToken(jwt({ realm_access: { roles: ['reviewer'] } }), 300);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(loadPermissions()).resolves.toBeUndefined();
    expect(getSessionUser()?.roles).toEqual(['reviewer']);
  });

  it('sign-out drops the stored permissions, so the next officer does not get them', async () => {
    setAccessToken(jwt({ realm_access: { roles: ['jbiocc_supervisor'] } }), 300);
    vi.stubGlobal('fetch', me({ permissions: ['help:tickets:intake'] }));
    await loadPermissions();
    clearAccessToken();
    setAccessToken(jwt({ realm_access: { roles: ['handling_staff'] } }), 300);
    expect(getSessionUser()?.roles).toEqual(['handling_staff']);
  });
});
