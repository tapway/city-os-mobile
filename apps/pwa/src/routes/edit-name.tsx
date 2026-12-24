import { useEffect, useState, type ChangeEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Block, Link, List, ListInput, Navbar, Popup } from 'konsta/react';
import { ApiError } from '../lib/api';
import { getName, nameProblem, saveName } from '../lib/account-api';
import { hydrateUser, type SessionUser } from '../lib/auth';
import { useLang } from '../i18n/react';

/** Keycloak refuses (403) until the realm lets the mobile app manage the account. */
function errorText(err: unknown, t: ReturnType<typeof useLang>['t']): string {
  if (err instanceof ApiError && err.status === 403) return t('profile.nameNotAllowed');
  if (err instanceof ApiError && err.status === 422) return t('profile.nameInvalid');
  return err instanceof Error ? err.message : t('profile.nameFailed');
}

export function EditNameSheet({
  opened,
  onClose,
  onSaved,
}: {
  opened: boolean;
  onClose: () => void;
  onSaved: (user: SessionUser | null) => void;
}) {
  const { t } = useLang();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  const current = useQuery({ queryKey: ['account', 'name'], queryFn: getName, enabled: opened, retry: false });
  useEffect(() => {
    if (opened && current.data) {
      setFirstName(current.data.firstName);
      setLastName(current.data.lastName);
    }
  }, [opened, current.data]);

  const save = useMutation({
    mutationFn: () => saveName({ firstName, lastName }),
    onSuccess: async () => {
      await current.refetch();
      onSaved(await hydrateUser());
      onClose();
    },
  });

  const problem = nameProblem({ firstName, lastName });
  const unchanged =
    firstName.trim() === current.data?.firstName && lastName.trim() === current.data?.lastName;
  const canSave = !!current.data && !problem && !unchanged && !save.isPending;
  const error = save.error ?? current.error;

  const close = () => {
    save.reset();
    onClose();
  };

  return (
    <Popup opened={opened} onBackdropClick={close}>
      <Navbar
        title={t('profile.editName')}
        left={<Link onClick={close}>{t('create.cancel')}</Link>}
        right={
          <Link onClick={() => canSave && save.mutate()} className={canSave ? 'font-semibold' : 'opacity-40'} aria-disabled={!canSave}>
            {save.isPending ? t('profile.saving') : t('profile.save')}
          </Link>
        }
      />
      <List strong inset>
        <ListInput
          inputId="first-name"
          label={<label htmlFor="first-name">{t('profile.firstName')}</label>}
          value={firstName}
          autoComplete="given-name"
          disabled={!current.data}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setFirstName(e.target.value)}
        />
        <ListInput
          inputId="last-name"
          label={<label htmlFor="last-name">{t('profile.lastName')}</label>}
          value={lastName}
          autoComplete="family-name"
          disabled={!current.data}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setLastName(e.target.value)}
        />
      </List>
      <Block className="text-sm">
        {current.isLoading && <p style={{ color: 'var(--ink-dim)' }}>{t('profile.loading')}</p>}
        {error && <p role="alert" style={{ color: 'var(--danger)' }}>{errorText(error, t)}</p>}
        {!error && current.data && problem && <p style={{ color: 'var(--ink-dim)' }}>{t(problem)}</p>}
        {!error && current.data && !problem && <p style={{ color: 'var(--ink-dim)' }}>{t('profile.nameHint')}</p>}
      </Block>
    </Popup>
  );
}
