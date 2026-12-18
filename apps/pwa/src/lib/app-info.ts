/**
 * About and Help content, set per council at build time (VITE_* in the PWA's
 * .env). A row whose value is unset is not shown.
 */
type Env = Record<string, string | undefined>;
export interface Contact {
  label: string;
  href: string;
}

const clean = (v: string | undefined) => v?.trim() || null;
const digits = (v: string) => v.replace(/[^\d+]/g, '');
const httpsOnly = (v: string | undefined) => {
  const url = clean(v);
  return url && /^https:\/\//i.test(url) ? url : null;
};

export function appInfo(env: Env = import.meta.env) {
  const email = clean(env.VITE_SUPPORT_EMAIL);
  const phone = clean(env.VITE_SUPPORT_PHONE);
  const whatsapp = clean(env.VITE_SUPPORT_WHATSAPP);
  return {
    council: clean(env.VITE_COUNCIL_NAME),
    email: email ? { label: email, href: `mailto:${email}` } : null,
    phone: phone ? { label: phone, href: `tel:${digits(phone)}` } : null,
    whatsapp: whatsapp ? { label: whatsapp, href: `https://wa.me/${digits(whatsapp).replace(/^\+/, '')}` } : null,
    terms: httpsOnly(env.VITE_TERMS_URL),
    privacy: httpsOnly(env.VITE_PRIVACY_URL),
  };
}

/** What a Report A Problem ticket starts with. */
export function problemReport(version: string, server: string, device: string) {
  return {
    title: 'App Problem',
    description: `\n\n---\nApp version: ${version}\nServer: ${server}\nDevice: ${device}`,
  };
}
