import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getName, getPhone, nameProblem, normalisePhone, phoneProblem, saveName, savePhone, signOutEverywhere } from '../src/lib/account-api';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('account API client', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads the name from the BFF', async () => {
    fetchMock.mockResolvedValueOnce(json({ firstName: 'Aina', lastName: 'Old' }));
    expect(await getName()).toEqual({ firstName: 'Aina', lastName: 'Old' });
    expect(fetchMock.mock.calls[0]![0]).toBe('/auth/account/name');
  });

  it('saves the trimmed name with PUT', async () => {
    fetchMock.mockResolvedValueOnce(json({ firstName: 'Aina', lastName: 'New' }));
    await saveName({ firstName: ' Aina ', lastName: 'New ' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/auth/account/name');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ firstName: 'Aina', lastName: 'New' });
  });
});

describe('signOutEverywhere', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('posts to the BFF and fails loudly when Keycloak refuses', async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 'logged_out' }));
    await signOutEverywhere();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/auth/account/sign-out-everywhere');
    expect(init.method).toBe('POST');

    fetchMock.mockResolvedValueOnce(json({ detail: 'no' }, 403));
    await expect(signOutEverywhere()).rejects.toMatchObject({ status: 403 });
  });
});

describe('nameProblem', () => {
  it('accepts a normal name', () => {
    expect(nameProblem({ firstName: 'Nur Aina', lastName: "bt Abd' Rahman" })).toBeNull();
  });

  it('matches the BFF rules: both parts, 1 to 100 characters, one line', () => {
    expect(nameProblem({ firstName: ' ', lastName: 'B' })).toBe('profile.nameRequired');
    expect(nameProblem({ firstName: 'A', lastName: '' })).toBe('profile.nameRequired');
    expect(nameProblem({ firstName: 'A'.repeat(101), lastName: 'B' })).toBe('profile.nameInvalid');
    expect(nameProblem({ firstName: 'A\tB', lastName: 'C' })).toBe('profile.nameInvalid');
  });
});

describe('phone number', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads and saves through the BFF', async () => {
    fetchMock.mockResolvedValueOnce(json({ phoneNumber: '+60123456789' }));
    expect(await getPhone()).toEqual({ phoneNumber: '+60123456789' });
    expect(fetchMock.mock.calls[0]![0]).toBe('/auth/account/phone');

    fetchMock.mockResolvedValueOnce(json({ phoneNumber: '+60123456789' }));
    await savePhone('012-345 6789');
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe('/auth/account/phone');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ phoneNumber: '+60123456789' });
  });

  it('normalises Malaysian numbers like the BFF', () => {
    expect(normalisePhone('012-345 6789')).toBe('+60123456789');
    expect(normalisePhone('+60 12-345 6789')).toBe('+60123456789');
    expect(normalisePhone('60123456789')).toBe('+60123456789');
    expect(normalisePhone('(03) 1234.5678')).toBe('+60312345678');
    expect(normalisePhone('  ')).toBe('');
  });

  it('only offers Save for a Malaysian number or an empty field', () => {
    expect(phoneProblem('011-2345 6789')).toBeNull();
    expect(phoneProblem('')).toBeNull();
    expect(phoneProblem('+65 9123 4567')).toBe('profile.phoneInvalid');
    expect(phoneProblem('12345')).toBe('profile.phoneInvalid');
    expect(phoneProblem('0123abc456')).toBe('profile.phoneInvalid');
  });
});
