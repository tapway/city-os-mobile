/**
 * App Lock: the phone's fingerprint or face (WebAuthn, platform authenticator,
 * user verification required) before the app shows anything. A screen lock on
 * this phone only, not a second sign-in factor: nothing is sent to the server.
 */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'appLock';
export const LOCK_AFTER_MS = 5 * 60 * 1000;

/** The credential id when the lock is on for this officer, else null. */
export function lockCredential(user: string | null, store: Store = localStorage): string | null {
  if (!user) return null;
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? 'null') as { user?: string; cred?: string } | null;
    return saved?.user === user && typeof saved.cred === 'string' ? saved.cred : null;
  } catch {
    return null;
  }
}

export function saveLock(user: string, cred: string, store: Store = localStorage): void {
  store.setItem(KEY, JSON.stringify({ user, cred }));
}

export function clearLock(store: Store = localStorage): void {
  store.removeItem(KEY);
}

// Unlocked for this page load only: a cold start always asks again.
let unlocked = false;
export const isUnlocked = () => unlocked;
export const setUnlocked = (v: boolean) => {
  unlocked = v;
};

/** The id App Lock is keyed on: the token subject, or the username when there is none. */
export const lockUser = (u: { sub: string | null; username: string | null } | null) => u?.sub ?? u?.username ?? null;

/** True when the app was hidden for at least LOCK_AFTER_MS. */
export function lockOnReturn(hiddenAt: number | null, now: number): boolean {
  return hiddenAt !== null && now - hiddenAt >= LOCK_AFTER_MS;
}

export async function lockSupported(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const challenge = () => crypto.getRandomValues(new Uint8Array(32));

/** Asks for the fingerprint or face once and returns the new credential id. */
export async function enrolLock(user: string, displayName: string): Promise<string> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: challenge(),
      rp: { name: 'City OS Mobile' },
      user: { id: new TextEncoder().encode(user), name: user, displayName },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('cancelled');
  return b64(cred.rawId);
}

/** Resolves when the phone has checked the officer; rejects if cancelled or failed. */
export async function unlock(cred: string): Promise<void> {
  const ok = await navigator.credentials.get({
    publicKey: {
      challenge: challenge(),
      allowCredentials: [{ type: 'public-key', id: unb64(cred) }],
      userVerification: 'required',
      timeout: 60_000,
    },
  });
  if (!ok) throw new Error('cancelled');
}
