import { describe, it, expect, vi, afterEach } from 'vitest';
import { setAccessToken, getSessionUser, hydrateUser, clearAccessToken } from '../src/lib/auth';
import { canCreateTickets } from '../src/lib/permissions';

const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;

afterEach(() => {
  clearAccessToken();
  vi.unstubAllGlobals();
});

describe('rememberUser keeps the hydrated identity', () => {
  it('a refreshed token without preferred_username does not erase the username', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ sub: 's1', username: 'ali', name: 'Ali', roles: ['handling_staff'] }), { status: 200 })));
    await hydrateUser();
    setAccessToken(jwt({ name: 'Ali', realm_access: { roles: ['handling_staff'] } }), 300);
    expect(getSessionUser()?.username).toBe('ali');
    expect(getSessionUser()?.sub).toBe('s1');
  });
  it('City Help client roles in the access token count as roles', () => {
    setAccessToken(jwt({
      preferred_username: 'mohd',
      realm_access: { roles: ['officer'] },
      resource_access: {
        'city-help': { roles: ['help:tickets:intake'] },
        'city-nexus': { roles: ['nexus:data:write'] },
      },
    }), 300);
    const roles = getSessionUser()?.roles ?? [];
    expect(roles).toEqual(expect.arrayContaining(['officer', 'help:tickets:intake']));
    expect(roles).not.toContain('nexus:data:write');
    expect(canCreateTickets(roles)).toBe(true);
  });
  it('a token without any roles keeps the roles already known', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ sub: 's1', username: 'ali', name: 'Ali', roles: ['help:tickets:intake'] }), { status: 200 })));
    await hydrateUser();
    setAccessToken(jwt({ name: 'Ali' }), 300);
    expect(getSessionUser()?.roles).toEqual(['help:tickets:intake']);
  });
  it('a token that has the claims still wins', async () => {
    setAccessToken(jwt({ preferred_username: 'budi', sub: 's2' }), 300);
    expect(getSessionUser()?.username).toBe('budi');
  });
});
