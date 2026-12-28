import { describe, expect, it } from 'vitest';
import { appInfo, problemReport } from '../src/lib/app-info';

describe('app info', () => {
  it('hides every contact that is not set', () => {
    const info = appInfo({});
    expect(info.email).toBeNull();
    expect(info.phone).toBeNull();
    expect(info.whatsapp).toBeNull();
    expect(info.terms).toBeNull();
    expect(info.privacy).toBeNull();
    expect(info.council).toBeNull();
  });

  it('builds links the phone can open', () => {
    const info = appInfo({
      VITE_SUPPORT_EMAIL: ' help@example.com ',
      VITE_SUPPORT_PHONE: '+60 3-1234 5678',
      VITE_SUPPORT_WHATSAPP: '+60 12-345 6789',
    });
    expect(info.email).toEqual({ label: 'help@example.com', href: 'mailto:help@example.com' });
    expect(info.phone).toEqual({ label: '+60 3-1234 5678', href: 'tel:+60312345678' });
    expect(info.whatsapp).toEqual({ label: '+60 12-345 6789', href: 'https://wa.me/60123456789' });
  });

  it('accepts only https links for terms and privacy', () => {
    expect(appInfo({ VITE_TERMS_URL: 'https://example.com/terms' }).terms).toBe('https://example.com/terms');
    expect(appInfo({ VITE_TERMS_URL: 'javascript:alert(1)' }).terms).toBeNull();
    expect(appInfo({ VITE_PRIVACY_URL: 'http://example.com/p' }).privacy).toBeNull();
  });

  it('starts a problem report with what support needs', () => {
    const r = problemReport('0.1.0', 'mobile-test.example.com', 'Mozilla/5.0 (Linux; Android 15)');
    expect(r.title).toBe('App Problem');
    expect(r.description).toContain('App version: 0.1.0');
    expect(r.description).toContain('Server: mobile-test.example.com');
    expect(r.description).toContain('Device: Mozilla/5.0 (Linux; Android 15)');
  });
});
