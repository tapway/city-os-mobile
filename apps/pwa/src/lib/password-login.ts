/**
 * Password sign-in (auth mode "password").
 *
 * The BFF does the OAuth password grant, so the browser never leaves the app
 * and never has to resolve Keycloak's hostname. This module is framework-free
 * so the rules (messages, busy guard) are unit-testable without a DOM.
 *
 * The password and the code are only ever passed to fetch(): they are not
 * stored or logged. Between the two pages the password waits in the
 * controller's closure, never in the state the form renders.
 */
import { setAccessToken } from './auth';
import type { MessageKey } from '../i18n';

export type AuthMode = 'password' | 'pkce';

/** Sign-in error message keys by HTTP status; rendered with t() at display time (EN/BM). */
export const LOGIN_ERROR_KEYS = {
  401: 'login.error.401',
  403: 'login.error.403',
  422: 'login.error.422',
  429: 'login.error.429',
  503: 'login.error.503',
} as const satisfies Record<number, MessageKey>;

export function loginErrorKey(status: number): MessageKey {
  const known = LOGIN_ERROR_KEYS[status as keyof typeof LOGIN_ERROR_KEYS];
  if (known) return known;
  return status >= 500 ? LOGIN_ERROR_KEYS[503] : 'login.error.generic';
}

export async function fetchAuthMode(): Promise<AuthMode> {
  try {
    const resp = await fetch('/auth/config');
    if (resp.ok) {
      const data = (await resp.json()) as { mode?: string };
      if (data.mode === 'pkce' || data.mode === 'password') return data.mode;
    }
  } catch {
    // fall through to the default
  }
  return 'password';
}

export type LoginResult = { ok: true } | { ok: false; messageKey: MessageKey };

export async function submitPasswordLogin(username: string, password: string, otp?: string): Promise<LoginResult> {
  let resp: Response;
  try {
    resp = await fetch('/auth/password-login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(otp ? { username, password, code: otp } : { username, password }),
    });
  } catch {
    return { ok: false, messageKey: LOGIN_ERROR_KEYS[503] };
  }

  if (resp.ok) {
    try {
      const data = (await resp.json()) as { access_token?: string; expires_in?: number };
      if (data.access_token) {
        setAccessToken(data.access_token, data.expires_in ?? 300);
        return { ok: true };
      }
    } catch {
      // fall through
    }
    return { ok: false, messageKey: 'login.error.generic' };
  }

  // Keycloak answers a wrong code exactly like a wrong password, so never say which.
  if (resp.status === 401 && otp) return { ok: false, messageKey: 'login.error.401code' };
  return { ok: false, messageKey: loginErrorKey(resp.status) };
}

/*
 * Remembered usernames (issue #26): whether a username signed in with a code
 * last time on this phone. Only the lower-cased username and a yes or no are
 * stored, never the code or the password. Phones are shared, so only the last
 * few usernames are kept, newest first. A list, not an object: an object would
 * put all-digit usernames first and lose the order.
 */
const CODE_PREF_KEY = 'cityos.login.usesCode';
const MAX_REMEMBERED = 5;

type CodePref = [username: string, usesCode: boolean];

function readPrefs(): CodePref[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(CODE_PREF_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is CodePref => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'boolean',
    );
  } catch {
    return [];
  }
}

/** true = uses a code, false = does not, null = not known on this phone. */
export function codePreference(username: string): boolean | null {
  const name = username.trim().toLowerCase();
  return readPrefs().find(([u]) => u === name)?.[1] ?? null;
}

export function rememberCodePreference(username: string, usesCode: boolean): void {
  try {
    const name = username.trim().toLowerCase();
    const others = readPrefs().filter(([u]) => u !== name);
    const prefs: CodePref[] = [[name, usesCode], ...others];
    globalThis.localStorage?.setItem(CODE_PREF_KEY, JSON.stringify(prefs.slice(0, MAX_REMEMBERED)));
  } catch {
    // Private mode or full storage: the user just sees the full flow next time.
  }
}

/** 6 to 8 digits, spaces ignored; null when the shape is wrong. */
export function normaliseCode(raw: string): string | null {
  const code = raw.replace(/\s+/g, '');
  return /^\d{6,8}$/.test(code) ? code : null;
}

export interface LoginState {
  busy: boolean;
  error: MessageKey | null;
  step: 'credentials' | 'code';
  username: string;
  /** Offer "I don't use a code"; hidden for a username known to use one until an attempt fails. */
  showNoCode: boolean;
}

interface ControllerDeps {
  submit: (username: string, password: string, otp?: string) => Promise<LoginResult>;
  onSuccess: () => void;
  store?: { get: (username: string) => boolean | null; set: (username: string, usesCode: boolean) => void };
}

/**
 * Two pages: username and password, then the code. Keycloak needs all three in
 * one request, so Next sends nothing unless the username is known not to use a
 * code. The password waits in a closure between the pages, never in the state
 * the form renders, and is dropped on Back and after sign-in.
 */
export function createPasswordLoginController({
  submit,
  onSuccess,
  store = { get: codePreference, set: rememberCodePreference },
}: ControllerDeps) {
  let state: LoginState = { busy: false, error: null, step: 'credentials', username: '', showNoCode: true };
  let password: string | null = null;
  const listeners = new Set<() => void>();
  const set = (patch: Partial<LoginState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };

  async function send(otp: string | undefined, onFail: Partial<LoginState>): Promise<void> {
    if (state.busy || password === null) return;
    set({ busy: true, error: null });
    let result: LoginResult;
    try {
      result = await submit(state.username, password, otp);
    } catch {
      result = { ok: false, messageKey: 'login.error.generic' };
    }
    if (result.ok) {
      store.set(state.username, !!otp);
      password = null;
      set({ busy: false, error: null });
      onSuccess();
    } else {
      set({ busy: false, error: result.messageKey, ...onFail });
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async next(username: string, pw: string): Promise<void> {
      if (state.busy) return;
      const name = username.trim();
      if (!name || !pw.trim()) {
        set({ error: LOGIN_ERROR_KEYS[422], username: name });
        return;
      }
      password = pw;
      const known = store.get(name);
      if (known === false) {
        set({ username: name });
        // A code may have been added to the account since: fall back to the code page.
        await send(undefined, { step: 'code', showNoCode: true });
        return;
      }
      set({ step: 'code', username: name, showNoCode: known !== true, error: null });
    },
    async submitCode(raw: string): Promise<void> {
      if (state.busy || password === null) return;
      const code = normaliseCode(raw);
      if (!code) {
        set({ error: 'login.error.code' });
        return;
      }
      await send(code, { showNoCode: true });
    },
    async skipCode(): Promise<void> {
      await send(undefined, { showNoCode: true });
    },
    back(): void {
      if (state.busy) return;
      password = null;
      set({ step: 'credentials', error: null });
    },
  };
}
