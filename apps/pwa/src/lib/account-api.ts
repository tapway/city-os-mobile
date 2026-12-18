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

/** End every session of this user, this phone's included. The caller then signs out locally. */
export const signOutEverywhere = () => apiJson('/auth/account/sign-out-everywhere', { method: 'POST' });
