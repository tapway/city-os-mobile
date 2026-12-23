/**
 * In-memory access token storage. NEVER persisted to localStorage/sessionStorage.
 *
 * Refresh happens via BFF /auth/refresh (HttpOnly cookie), so an app reload or
 * a phone waking from sleep has no in-memory token but may still hold a valid
 * 12h refresh cookie. `bootstrapSession()` is what turns that cookie back into
 * a usable session — screens must await it before deciding the user is signed out.
 */
import { cachesToClear } from './cache-policy';
import { clearAllDrafts } from './report-draft';

let accessToken: string | null = null;
let expiresAt = 0;

/** Single-flight guard: concurrent 401s must not each hit /auth/refresh. */
let refreshInFlight: Promise<string | null> | null = null;

/** Mirrors the JWT payload so the UI can show who is signed in / attribute notes. */
export interface SessionUser {
  sub: string | null;
  name: string | null;
  username: string | null;
  /** Role names plus the City Help permissions they grant (codes with ':'). */
  roles: string[];
}

let currentUser: SessionUser | null = null;

/**
 * City Help permissions from /api/v1/auth/me, kept on the phone so Work works offline.
 * Screens pick inboxes by permission, so a city's own role names (MBJB) need no app change (#41).
 */
const PERMISSIONS_KEY = 'city-os-mobile.permissions';
let permissions: string[] | null = null;

function storedPermissions(): string[] {
  if (permissions) return permissions;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(PERMISSIONS_KEY) ?? '[]');
    permissions = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    permissions = [];
  }
  return permissions;
}

const withPermissions = (roles: string[]): string[] => [...new Set([...roles, ...storedPermissions()])];

/** Fetch the officer's permissions. Never throws: on failure the stored ones (or role names alone) stay. */
export async function loadPermissions(): Promise<void> {
  try {
    const resp = await fetch('/api/v1/auth/me', {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      // iOS 15 Safari has no AbortSignal.timeout; there the call just has no time limit.
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(4000) : undefined,
    });
    if (!resp.ok) return;
    const got = ((await resp.json()) as { permissions?: unknown }).permissions;
    if (!Array.isArray(got)) return;
    permissions = got.filter((x): x is string => typeof x === 'string');
    try {
      localStorage.setItem(PERMISSIONS_KEY, JSON.stringify(permissions));
    } catch {
      // Storage full or blocked: keep them for this page load only.
    }
    if (currentUser) currentUser = { ...currentUser, roles: withPermissions(currentUser.roles) };
  } catch {
    // Offline or City Help down.
  }
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join(''),
    );
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function rememberUser(token: string): void {
  const claims = decodeJwtPayload(token);
  if (!claims) return;
  // Realm roles plus the City Help client roles, where its permissions live.
  const access = (r: unknown): string[] => {
    const roles = (r as { roles?: unknown } | undefined)?.roles;
    return Array.isArray(roles) ? roles.filter((x): x is string => typeof x === 'string') : [];
  };
  const resource = claims.resource_access as Record<string, unknown> | undefined;
  const roles = [...new Set([...access(claims.realm_access), ...access(resource?.['city-help'])])];
  // This realm's access token may omit preferred_username/sub; the identity
  // hydrated from the BFF must survive a token refresh, not be reset to null.
  const prev = currentUser;
  currentUser = {
    sub: (claims.sub as string) ?? prev?.sub ?? null,
    name: (claims.name as string) ?? prev?.name ?? null,
    username: (claims.preferred_username as string) ?? prev?.username ?? null,
    roles: withPermissions(roles.length ? roles : prev?.roles ?? []),
  };
}

export function setAccessToken(token: string, expiresInSec: number): void {
  accessToken = token;
  expiresAt = Date.now() + expiresInSec * 1000;
  rememberUser(token);
}

/**
 * Treat a token as spent this long before it actually expires, so a request
 * cannot race the expiry mid-flight. The margin is applied at read time (not
 * baked into the stored expiry) so a caller that passes 0 — "already expired" —
 * gets an expired token, not one kept alive by the margin itself.
 */
const EXPIRY_MARGIN_MS = 30_000;

export function getAccessToken(): string | null {
  if (!accessToken) return null;
  if (Date.now() >= expiresAt - EXPIRY_MARGIN_MS) return null;
  return accessToken;
}

export function getSessionUser(): SessionUser | null {
  return currentUser;
}

/** Actor string used for API writes — the human readable name, never a raw sub. */
export function getActor(): string {
  // The actor is persisted — on ticket events, and as the user_refs foreign key
  // in ticket_attendance_logs — so it must be a stable identifier. The display
  // name is not one: it carries spaces and matches no user_refs.id, so sending
  // it makes every GPS/attendance write fail its foreign key.
  return currentUser?.username || currentUser?.sub || 'mobile';
}

export function clearAccessToken(): void {
  accessToken = null;
  expiresAt = 0;
  currentUser = null;
  permissions = [];
  try {
    localStorage.removeItem(PERMISSIONS_KEY);
  } catch {
    // No storage (tests, private mode): nothing to clear.
  }
}

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const resp = await fetch('/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
      if (!resp.ok) {
        clearAccessToken();
        return null;
      }
      const data = (await resp.json()) as { access_token?: string; expires_in?: number };
      if (!data.access_token) return null;
      setAccessToken(data.access_token, data.expires_in ?? 300);
      return data.access_token;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Establish a session on app start / resume.
 *
 * Order matters: an access token may already be in memory (same tab), the
 * callback fragment may carry a fresh one (return from Keycloak), and only if
 * neither exists do we spend a network round trip on the refresh cookie.
 */
export async function bootstrapSession(): Promise<boolean> {
  if (!getAccessToken() && !initFromCallbackFragment()) {
    const refreshed = await refreshAccessToken();
    if (!refreshed) return false;
  }
  // The identity comes from the BFF: this realm's access token carries neither
  // preferred_username nor sub, so it cannot say who is signed in.
  if (!currentUser || !currentUser.username) await hydrateUser();
  await loadPermissions();
  return true;
}

/**
 * Ask the BFF who we are. The access token this realm issues carries only a
 * display name, and the app needs a stable identifier for attribution and for
 * the attendance/GPS foreign key — the BFF reads it from the ID token it holds.
 */
export async function hydrateUser(): Promise<SessionUser | null> {
  try {
    const resp = await fetch('/auth/me', { credentials: 'include' });
    if (!resp.ok) return currentUser; // keep whatever we already have
    const me = (await resp.json()) as Partial<SessionUser>;
    currentUser = {
      sub: me.sub ?? null,
      username: me.username ?? null,
      name: me.name ?? null,
      roles: withPermissions(me.roles ?? []),
    };
    return currentUser;
  } catch {
    return currentUser;
  }
}

/**
 * Session bootstrap, resolved once per page load and cached.
 *
 * Screens must not decide "signed out" from the in-memory token alone: after a
 * reload or a phone waking up, the memory is empty but the HttpOnly refresh
 * cookie may still be valid. Awaiting this first means a returning user lands
 * straight on their tickets instead of being bounced to the login screen.
 */
let sessionPromise: Promise<boolean> | null = null;

export function ensureSession(): Promise<boolean> {
  if (!sessionPromise) sessionPromise = bootstrapSession();
  return sessionPromise;
}

/**
 * Replace the cached session check. Sign-in without a page reload (password
 * login) must call markSignedIn(true), or route guards keep reusing the
 * "signed out" answer cached before the user typed their password. Sign-out
 * calls markSignedIn(false), which drops the cache so the next check asks again.
 */
export function markSignedIn(signedIn: boolean): void {
  sessionPromise = signedIn ? Promise.resolve(true) : null;
  if (signedIn) for (const listener of [...signedInListeners]) listener();
}

const signedInListeners = new Set<() => void>();

/** Run `listener` after each sign-in without a reload (e.g. to resume a paused sync). Returns an unsubscribe. */
export function onSignedIn(listener: () => void): () => void {
  signedInListeners.add(listener);
  return () => void signedInListeners.delete(listener);
}

export function initFromCallbackFragment(): boolean {
  const hash = window.location.hash.slice(1);
  if (!hash) return false;
  const params = new URLSearchParams(hash);
  const token = params.get('access_token');
  const expiresIn = params.get('expires_in');
  if (token && expiresIn) {
    setAccessToken(token, Number(expiresIn));
    // Drop the fragment so the token does not linger in history / referrer.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return true;
  }
  return false;
}

export function loginRedirect(): void {
  const returnTo = window.location.pathname + window.location.search;
  const params = new URLSearchParams();
  if (returnTo && returnTo !== '/login') params.set('returnTo', returnTo);
  // State the address the app is actually served from. The BFF cannot infer it:
  // the request reaches it through a proxy that rewrites Host to the upstream,
  // so only the browser knows. PWA_ORIGINS on the BFF decides whether to honour
  // it — an unchecked value here would make ?origin= an open redirect.
  params.set('origin', window.location.origin);
  window.location.href = `/auth/login?${params.toString()}`;
}

/** Drop the responses the service worker stored for this session (not the app-shell precache).
 *
 * Cache Storage is keyed by URL rather than by user, so a handset that changes
 * hands must not keep the previous officer's responses. The shell is
 * re-precached on the next load, so clearing everything is safe.
 */
async function clearCachedResponses(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const names = await caches.keys();
    await Promise.all(cachesToClear(names).map((name) => caches.delete(name)));
  } catch {
    // Storage unavailable (private mode, quota) — nothing to clear.
  }
}

export async function logout(): Promise<void> {
  try {
    await fetch('/auth/logout', { method: 'POST', credentials: 'include' });
  } finally {
    await clearCachedResponses();
    // A shared handset must not keep the last officer's unsent report (it can hold a caller's phone number).
    await clearAllDrafts().catch(() => undefined);
    clearAccessToken();
    markSignedIn(false);
    window.location.href = '/login';
  }
}