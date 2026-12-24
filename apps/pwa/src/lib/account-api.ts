/** The signed-in user's own account, through the BFF (which forwards to Keycloak). */
import { apiJson } from './api';
import type { MessageKey } from '../i18n';

export interface Name {
  firstName: string;
  lastName: string;
}

/** Same limit as the BFF, so Save is only offered for a name it will accept. */
export const NAME_MAX = 100;

export function nameProblem({ firstName, lastName }: Name): MessageKey | null {
  const parts = [firstName.trim(), lastName.trim()];
  if (parts.some((p) => !p)) return 'profile.nameRequired';
  // eslint-disable-next-line no-control-regex
  if (parts.some((p) => p.length > NAME_MAX || /[\x00-\x1f]/.test(p))) return 'profile.nameInvalid';
  return null;
}

export const getName = () => apiJson<Name>('/auth/account/name');

export const saveName = ({ firstName, lastName }: Name) =>
  apiJson<Name>('/auth/account/name', {
    method: 'PUT',
    body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim() }),
  });

export interface Phone {
  phoneNumber: string;
}

/** Same rule as the BFF and the realm (city-guard#101): Malaysian numbers, saved as +60 then 8 to 10 digits. */
export function normalisePhone(typed: string): string {
  const digits = typed.replace(/[\s\-.()]/g, '');
  if (digits.startsWith('0')) return `+60${digits.slice(1)}`;
  if (digits.startsWith('60')) return `+${digits}`;
  return digits;
}

export function phoneProblem(typed: string): MessageKey | null {
  const phone = normalisePhone(typed);
  return phone === '' || /^\+60[1-9][0-9]{7,9}$/.test(phone) ? null : 'profile.phoneInvalid';
}

export const getPhone = () => apiJson<Phone>('/auth/account/phone');

export const savePhone = (typed: string) =>
  apiJson<Phone>('/auth/account/phone', { method: 'PUT', body: JSON.stringify({ phoneNumber: normalisePhone(typed) }) });

/** End every session of this user, this phone's included. The caller then signs out locally. */
export const signOutEverywhere = () => apiJson('/auth/account/sign-out-everywhere', { method: 'POST' });
