import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  createPasswordLoginController,
  codePreference,
  rememberCodePreference,
  submitPasswordLogin,
  type LoginResult,
} from '../src/lib/password-login';
import { PasswordLoginFields } from '../src/routes/password-login-form';
import { clearAccessToken } from '../src/lib/auth';

const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** In-memory stand-in for the remembered usernames. */
function memoryStore(initial: Record<string, boolean> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get: (u: string) => map.get(u.toLowerCase()) ?? null,
    set: (u: string, uses: boolean) => void map.set(u.toLowerCase(), uses),
    map,
  };
}

function setup(results: LoginResult[] = [{ ok: true }], remembered: Record<string, boolean> = {}) {
  const submit = vi.fn<(u: string, p: string, otp?: string) => Promise<LoginResult>>();
  for (const r of results) submit.mockResolvedValueOnce(r);
  const onSuccess = vi.fn();
  const store = memoryStore(remembered);
  const c = createPasswordLoginController({ submit, onSuccess, store });
  return { c, submit, onSuccess, store };
}

describe('submitPasswordLogin sends the code', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearAccessToken();
  });

  it('adds the code to the body when given and leaves it out when not', async () => {
    const f = vi.fn().mockResolvedValue(reply(200, { access_token: 'tok', expires_in: 300 }));
    vi.stubGlobal('fetch', f);
    await submitPasswordLogin('ops_user', 'pw', '482913');
    expect(JSON.parse(f.mock.calls[0]![1].body)).toEqual({ username: 'ops_user', password: 'pw', code: '482913' });
    await submitPasswordLogin('ops_user', 'pw');
    expect(JSON.parse(f.mock.calls[1]![1].body)).toEqual({ username: 'ops_user', password: 'pw' });
  });

  it('reads 401 as a wrong username, password or code when a code was sent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(401)));
    expect(await submitPasswordLogin('u', 'p', '123456')).toEqual({ ok: false, messageKey: 'login.error.401code' });
    expect(await submitPasswordLogin('u', 'p')).toEqual({ ok: false, messageKey: 'login.error.401' });
  });
});

describe('remembered usernames', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubStorage(initial?: string) {
    const data = new Map<string, string>(initial ? [['cityos.login.usesCode', initial]] : []);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    });
    return data;
  }

  it('stores only the lower-cased username and a yes or no', () => {
    const data = stubStorage();
    expect(codePreference('Ops_User')).toBeNull();
    rememberCodePreference('Ops_User', true);
    rememberCodePreference('field1', false);
    expect(codePreference('ops_user')).toBe(true);
    expect(codePreference('FIELD1')).toBe(false);
    expect(JSON.parse([...data.values()][0]!)).toEqual([
      ['field1', false],
      ['ops_user', true],
    ]);
  });

  it('keeps only the last 5 usernames on a shared phone, also when they are all digits', () => {
    const data = stubStorage();
    for (const u of ['900', 'a', 'b', 'c', '100']) rememberCodePreference(u, true);
    rememberCodePreference('900', false); // signs in again: now the newest
    rememberCodePreference('d', true);
    expect(JSON.parse([...data.values()][0]!).map(([u]: [string]) => u)).toEqual(['d', '900', '100', 'c', 'b']);
    expect(codePreference('a')).toBeNull();
    expect(codePreference('900')).toBe(false);
  });

  it('ignores stored values it cannot read, and replaces the earlier uncapped format', () => {
    const data = stubStorage('{"old1":true,"old2":false}');
    expect(codePreference('old1')).toBeNull();
    rememberCodePreference('u', true);
    expect(JSON.parse([...data.values()][0]!)).toEqual([['u', true]]);
    stubStorage('not json');
    expect(codePreference('u')).toBeNull();
  });

  it('works without storage (private mode)', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(codePreference('u')).toBeNull();
    expect(() => rememberCodePreference('u', true)).not.toThrow();
  });
});

describe('sign-in controller: password, then code', () => {
  it('Next does not call the server and opens the code page', async () => {
    const { c, submit } = setup();
    await c.next('ops_user', 'pw');
    expect(submit).not.toHaveBeenCalled();
    expect(c.getState()).toMatchObject({ step: 'code', username: 'ops_user', showNoCode: true, error: null });
  });

  it('refuses blank fields without calling the server', async () => {
    const { c, submit } = setup();
    await c.next('  ', 'pw');
    await c.next('u', '');
    expect(submit).not.toHaveBeenCalled();
    expect(c.getState()).toMatchObject({ step: 'credentials', error: 'login.error.422' });
  });

  it('sends username, password and code together, then remembers the username uses a code', async () => {
    const { c, submit, onSuccess, store } = setup();
    await c.next(' ops_user ', 'pw');
    await c.submitCode(' 482 913 ');
    expect(submit).toHaveBeenCalledWith('ops_user', 'pw', '482913');
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(store.get('ops_user')).toBe(true);
  });

  it('checks the code shape before sending', async () => {
    const { c, submit } = setup();
    await c.next('u', 'p');
    await c.submitCode('12a');
    expect(submit).not.toHaveBeenCalled();
    expect(c.getState().error).toBe('login.error.code');
  });

  it("I don't use a code: sends without one and remembers that", async () => {
    const { c, submit, store, onSuccess } = setup();
    await c.next('field1', 'pw');
    await c.skipCode();
    expect(submit).toHaveBeenCalledWith('field1', 'pw', undefined);
    expect(onSuccess).toHaveBeenCalled();
    expect(store.get('field1')).toBe(false);
  });

  it('a username known to use a code hides the no-code button until a failure', async () => {
    const { c } = setup([{ ok: false, messageKey: 'login.error.401code' }], { ops_user: true });
    await c.next('ops_user', 'pw');
    expect(c.getState()).toMatchObject({ step: 'code', showNoCode: false });
    await c.submitCode('111111');
    expect(c.getState()).toMatchObject({ step: 'code', showNoCode: true, error: 'login.error.401code' });
  });

  it('a username known not to use a code signs in from Next', async () => {
    const { c, submit, onSuccess } = setup([{ ok: true }], { field1: false });
    await c.next('field1', 'pw');
    expect(submit).toHaveBeenCalledWith('field1', 'pw', undefined);
    expect(onSuccess).toHaveBeenCalled();
  });

  it('...and goes to the code page if that now fails (a code was added to the account)', async () => {
    const { c } = setup([{ ok: false, messageKey: 'login.error.401' }], { field1: false });
    await c.next('field1', 'pw');
    expect(c.getState()).toMatchObject({ step: 'code', showNoCode: true, error: 'login.error.401' });
  });

  it('Back returns to the password page, keeps the username and drops the password', async () => {
    const { c, submit } = setup();
    await c.next('ops_user', 'pw');
    c.back();
    expect(c.getState()).toMatchObject({ step: 'credentials', username: 'ops_user', error: null });
    await c.submitCode('482913');
    expect(submit).not.toHaveBeenCalled();
  });

  it('ignores a second tap while a sign-in is in flight', async () => {
    let release!: (v: LoginResult) => void;
    const submit = vi.fn(() => new Promise<LoginResult>((r) => (release = r)));
    const onSuccess = vi.fn();
    const c = createPasswordLoginController({ submit, onSuccess, store: memoryStore() });
    await c.next('u', 'p');
    const first = c.submitCode('482913');
    expect(c.getState().busy).toBe(true);
    await c.submitCode('482913');
    expect(submit).toHaveBeenCalledTimes(1);
    release({ ok: true });
    await first;
    expect(c.getState().busy).toBe(false);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('does not keep the password in its visible state', async () => {
    const { c } = setup();
    await c.next('u', 'pw-secret');
    expect(JSON.stringify(c.getState())).not.toContain('pw-secret');
  });
});

describe('code page markup', () => {
  const render = (showNoCode: boolean, error: 'login.error.401code' | null = null) =>
    renderToStaticMarkup(
      createElement(PasswordLoginFields, {
        busy: false,
        error,
        step: 'code',
        username: 'ops_user',
        showNoCode,
        onNext: () => {},
        onCode: () => {},
        onSkipCode: () => {},
        onBack: () => {},
      }),
    ).toLowerCase();

  it('has one numeric code field the phone can fill from an SMS or app', () => {
    const html = render(true);
    expect(html).toContain('id="login-otp"');
    expect(html).toContain('inputmode="numeric"');
    expect(html).toContain('autocomplete="one-time-code"');
    expect(html).not.toContain('type="password"');
    expect(html).toContain('ops_user');
    expect(html).toContain('i don&#x27;t use a code');
  });

  it("hides I don't use a code for a username known to use one", () => {
    expect(render(false)).not.toContain('i don&#x27;t use a code');
  });

  it('shows the error as an alert', () => {
    expect(render(true, 'login.error.401code')).toMatch(/role="alert"[^>]*>[^<]*wrong username, password or code/);
  });

  it('codePage_render_showsSixBoxesOverOneSixDigitInput', () => {
    const html = render(true);
    expect(html.match(/data-testid="otp-box"/g)).toHaveLength(6);
    expect(html).toContain('maxlength="6"');
    expect(html).toContain('aria-label="code"');
  });

  it('codePage_render_mainButtonSaysVerify', () => {
    expect(render(true)).toMatch(/type="submit"[^>]*>[^<]*verify</);
  });

  it('codePage_error_marksEveryBoxAndTheInputInvalid', () => {
    const html = render(true, 'login.error.401code');
    expect(html.match(/otp-box-bad/g)).toHaveLength(6);
    expect(html).toContain('aria-invalid="true"');
  });

  it('passwordPage_render_mainButtonSaysSignIn', () => {
    const html = renderToStaticMarkup(
      createElement(PasswordLoginFields, {
        busy: false,
        error: null,
        step: 'credentials',
        username: '',
        showNoCode: true,
        onNext: () => {},
        onCode: () => {},
        onSkipCode: () => {},
        onBack: () => {},
      }),
    ).toLowerCase();
    expect(html).toMatch(/type="submit"[^>]*>[^<]*sign in</);
  });
});
