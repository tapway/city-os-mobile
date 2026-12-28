import { useEffect, useState, type ChangeEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { Button, Link, List, ListInput, ListItem, Radio, Sheet } from 'konsta/react';
import { assignDepartment, listDepartments, nudgeTicket, reviewTicket, verifyTicket, type TicketDetail } from '../lib/help-api';
import { clampNote } from '../lib/ticket-actions';
import type { RoleActionId } from '../lib/role-actions';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLang } from '../i18n/react';
import { msgOf, type Msg } from '../i18n';
import type { MessageKey } from '../i18n/en';

const TITLE: Record<RoleActionId, MessageKey> = {
  assign: 'role.assign',
  reassign: 'role.reassign',
  send_back: 'role.sendBack',
  approve: 'role.approve',
  nudge: 'role.nudge',
  void: 'role.void',
  verify: 'role.confirm',
};

export const DONE_NOTICE: Record<RoleActionId, MessageKey> = {
  assign: 'role.done.assign',
  reassign: 'role.done.assign',
  send_back: 'role.done.sendBack',
  approve: 'role.done.approve',
  nudge: 'role.done.nudge',
  void: 'role.done.void',
  verify: 'role.done.confirm',
};

const NUDGE_PRESETS: MessageKey[] = ['nudge.preset.update', 'nudge.preset.overdue', 'nudge.preset.eta'];

/**
 * Dispatch, review and supervision actions. They change who holds the ticket,
 * so unlike field updates they are never queued: they need a connection.
 */
export function RoleSheet({
  action,
  ticket,
  onClose,
  onDone,
}: {
  action: RoleActionId | null;
  ticket: TicketDetail;
  onClose: () => void;
  onDone: (action: RoleActionId) => void;
}) {
  const { t, tm, lang } = useLang();
  const online = useOnlineStatus();
  const [comment, setComment] = useState('');
  const [department, setDepartment] = useState<number | null>(null);
  const [preset, setPreset] = useState<MessageKey>(NUDGE_PRESETS[0]!);
  const [error, setError] = useState<Msg | null>(null);
  const picking = action === 'assign' || action === 'reassign';

  useEffect(() => {
    if (!action) return;
    setComment('');
    setDepartment(null);
    setPreset(NUDGE_PRESETS[0]!);
    setError(null);
  }, [action]);

  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: listDepartments,
    enabled: picking,
    staleTime: 10 * 60_000,
  });

  const run = useMutation({
    mutationFn: async (id: RoleActionId) => {
      const note = comment.trim();
      switch (id) {
        case 'assign':
        case 'reassign':
          await assignDepartment(ticket.ticket_uid, department!, note || undefined);
          return;
        case 'send_back':
          await reviewTicket(ticket.ticket_uid, 'reject', note);
          return;
        case 'approve':
          await reviewTicket(ticket.ticket_uid, 'approve', note || undefined);
          return;
        case 'nudge':
          await nudgeTicket(ticket.ticket_uid, note || t(preset));
          return;
        case 'void':
          await verifyTicket(ticket.ticket_uid, 'void', note || undefined);
          return;
        case 'verify':
          await verifyTicket(ticket.ticket_uid, 'confirm');
          return;
      }
    },
    onSuccess: (_, id) => onDone(id),
    onError: (err: Error) => setError(msgOf(err)),
  });

  const ready =
    online &&
    !run.isPending &&
    (!picking || (department !== null && department !== ticket.department_id)) &&
    (action !== 'send_back' || comment.trim().length > 0);

  const active = (departments.data ?? []).filter((d) => d.is_active);

  return (
    <Sheet opened={!!action} onBackdropClick={onClose} className="w-full pb-[env(safe-area-inset-bottom)]">
      {action && (
        <div className="flex max-h-[85vh] flex-col overflow-y-auto" data-testid={`role-sheet-${action}`}>
          <div className="mx-auto mt-2 h-1 w-8 rounded-full bg-black/25 dark:bg-white/30" aria-hidden="true" />
          <div className="flex items-center justify-between px-4 pt-3">
            <h2 className="m-0 text-xl font-medium">{t(TITLE[action])}</h2>
            <Link iconOnly onClick={onClose} aria-label={t('sheet.close')}>
              <X />
            </Link>
          </div>
          <p className="m-0 px-4 pt-1 text-sm ink-muted">
            <span className="num">{ticket.ticket_uid}</span> · {ticket.title}
          </p>

          {picking && (
            <>
              <p className="m-0 px-4 pt-4 font-medium">{t('assign.department')}</p>
              {departments.isLoading && <p className="m-0 px-4 pt-2 text-sm ink-muted">{t('assign.loading')}</p>}
              {departments.error && (
                <p role="alert" className="m-0 px-4 pt-2 text-sm ink-bad">
                  {t('assign.loadError', { message: (departments.error as Error).message })}
                </p>
              )}
              {active.length > 0 && (
                <List className="!my-1" role="radiogroup" aria-label={t('assign.department')}>
                  {active.map((d) => {
                    const current = d.id === ticket.department_id;
                    return (
                      <ListItem
                        key={d.id}
                        label
                        title={(lang === 'en' && d.name_en) || d.name}
                        after={current ? <span className="text-sm ink-muted">{t('assign.current')}</span> : undefined}
                        media={
                          <Radio
                            component="div"
                            value={d.id}
                            checked={department === d.id}
                            disabled={current}
                            onChange={() => setDepartment(d.id)}
                          />
                        }
                      />
                    );
                  })}
                </List>
              )}
            </>
          )}

          {action === 'nudge' && (
            <>
              <p className="m-0 px-4 pt-4 font-medium">{t('nudge.message')}</p>
              <List className="!my-1" role="radiogroup" aria-label={t('nudge.message')}>
                {NUDGE_PRESETS.map((key) => (
                  <ListItem
                    key={key}
                    label
                    title={<span className="whitespace-normal">{t(key)}</span>}
                    media={<Radio component="div" value={key} checked={!comment.trim() && preset === key} onChange={() => { setPreset(key); setComment(''); }} />}
                  />
                ))}
              </List>
            </>
          )}

          {action === 'send_back' && <p className="m-0 px-4 pt-3 text-sm ink-muted">{t('review.sendBackHint')}</p>}
          {action === 'void' && <p className="m-0 px-4 pt-3 text-sm ink-muted">{t('verify.voidHint')}</p>}
          {action === 'verify' && <p className="m-0 px-4 pt-3 text-sm ink-muted">{t('verify.confirmHint')}</p>}

          {/* Confirm takes no comment; Void's box is its reason. */}
          {action !== 'verify' && (
            <List className="!my-2">
              <ListInput
                outline
                type="textarea"
                inputId="role-sheet-comment"
                label={t(
                  action === 'send_back' ? 'sheet.commentRequired' : action === 'nudge' ? 'nudge.custom' : action === 'void' ? 'verify.reasonOptional' : 'sheet.commentOptional',
                )}
                value={comment}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setComment(clampNote(e.target.value))}
                inputClassName="!h-24 resize-none"
              />
            </List>
          )}

          {!online && <p className="m-0 px-4 text-sm ink-bad">{t('sheet.needOnline')}</p>}
          {error && (
            <p role="alert" className="m-0 px-4 text-sm ink-bad">
              {tm(error)}
            </p>
          )}

          <div className="flex gap-3 p-4">
            <Button large clear className="!w-auto px-5" onClick={onClose}>
              {t('sheet.cancel')}
            </Button>
            <Button large className="flex-1" disabled={!ready} onClick={() => run.mutate(action)} data-testid="role-sheet-confirm">
              {run.isPending ? t('detail.saving') : t(TITLE[action])}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
