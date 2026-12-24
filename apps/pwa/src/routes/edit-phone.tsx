import { useEffect, useState, type ChangeEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Block, Link, List, ListInput, Navbar, Popup } from 'konsta/react';
import { ApiError } from '../lib/api';
import { getPhone, normalisePhone, phoneProblem, savePhone } from '../lib/account-api';
import { useLang } from '../i18n/react';

/** Keycloak refuses (403) until the realm declares the phone number (city-guard#101). */
function errorText(err: unknown, t: ReturnType<typeof useLang>['t']): string {
  if (err instanceof ApiError && err.status === 403) return t('profile.phoneNotAllowed');
  if (err instanceof ApiError && err.status === 422) return t('profile.phoneInvalid');
  return err instanceof Error ? err.message : t('profile.phoneFailed');
}

export function EditPhoneSheet({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { t } = useLang();
  const [phone, setPhone] = useState('');

  const current = useQuery({ queryKey: ['account', 'phone'], queryFn: getPhone, enabled: opened, retry: false });
  useEffect(() => {
    if (opened && current.data) setPhone(current.data.phoneNumber);
  }, [opened, current.data]);

  const save = useMutation({
    mutationFn: () => savePhone(phone),
    onSuccess: async () => {
      await current.refetch();
      onClose();
    },
  });

  const problem = phoneProblem(phone);
  const unchanged = normalisePhone(phone) === current.data?.phoneNumber;
  const canSave = !!current.data && !problem && !unchanged && !save.isPending;
  const error = save.error ?? current.error;

  const close = () => {
    save.reset();
    onClose();
  };

  return (
    <Popup opened={opened} onBackdropClick={close}>
      <Navbar
        title={t('profile.editPhone')}
        left={<Link onClick={close}>{t('create.cancel')}</Link>}
        right={
          <Link onClick={() => canSave && save.mutate()} className={canSave ? 'font-semibold' : 'opacity-40'} aria-disabled={!canSave}>
            {save.isPending ? t('profile.saving') : t('profile.save')}
          </Link>
        }
      />
      <List strong inset>
        <ListInput
          inputId="phone-number"
          label={<label htmlFor="phone-number">{t('profile.phone')}</label>}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="012-345 6789"
          value={phone}
          disabled={!current.data}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setPhone(e.target.value)}
        />
      </List>
      <Block className="text-sm">
        {current.isLoading && <p style={{ color: 'var(--ink-dim)' }}>{t('profile.loading')}</p>}
        {error && <p role="alert" style={{ color: 'var(--danger)' }}>{errorText(error, t)}</p>}
        {!error && current.data && problem && <p style={{ color: 'var(--ink-dim)' }}>{t(problem)}</p>}
        {!error && current.data && !problem && <p style={{ color: 'var(--ink-dim)' }}>{t('profile.phoneHint')}</p>}
      </Block>
    </Popup>
  );
}
