import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useCanGoBack, useParams, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Clock, AlertTriangle, Camera, X, Lock, AlertCircle } from 'lucide-react';
import { Block, BlockTitle, Button, List, ListInput, ListItem, NavbarBackLink } from 'konsta/react';
import {
  getTicket,
  getTimeline,
  statusUpdateRequest,
  sendStatusRequest,
  runTicketAction,
  registerEvidence,
  runEvidenceAction,
  deleteImage,
  uploadImage,
  type TicketDetail,
} from '../lib/help-api';
import { getActor, getSessionUser } from '../lib/auth';
import { listNotifications } from '../lib/notifications-api';
import { markTicketRead } from '../lib/alert-reads';
import { notifyAlertsChanged } from '../hooks/useUnreadAlerts';
import { enqueueMutation, hasQueuedForTicket } from '../lib/offline-queue';
import { submitStatusUpdate } from '../lib/submit-update';
import { submitEvidence } from '../lib/submit-evidence';
import { isTicketLocked } from '../lib/api';
import { LIVE_TICKET_QUERY } from '../lib/live-ticket';
import { actionButtons, missingRequirements, buildActionUpdate, staleConflictMessage, clampNote, noteCounter, type FieldAction } from '../lib/ticket-actions';
import { MAX_NOTE_LENGTH, MAX_EVIDENCE_PHOTOS } from '../lib/help-api';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useGeolocation, formatFixAge } from '../hooks/useGeolocation';
import { EvidenceImage } from './evidence-image';
import { RoleSheet, DONE_NOTICE } from './role-sheet';
import { CameraCard } from './camera-snapshot';
import { aiDetection, placeLabel } from '../lib/ticket-text';
import { inboxRoles, type InboxRole } from '../lib/work-inbox';
import { mainActions, type RoleActionId } from '../lib/role-actions';
import { useLang } from '../i18n/react';
import { statusLabel, stateLabel, eventLabel, anyStateLabel, sourceLabel } from '../i18n/labels';
import { formatDateTime } from '../i18n/format';
import { MsgError, msgOf, type Msg } from '../i18n';
import { formatCoords } from '../lib/coords';

const STATUS_CLASS: Record<string, string> = {
  default: 'bg-primary/15 text-primary',
  OPEN: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  IN_PROGRESS: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  RESOLVED: 'bg-green-500/15 text-green-700 dark:text-green-400',
};

interface PendingImage {
  file: File;
  preview: string;
}

export function TicketDetailPage() {
  const { t, tm, lang } = useLang();
  const { id: ticketUid } = useParams({ from: '/tickets/$id' });
  const navigate = useNavigate();
  const router = useRouter();
  // Back returns to where the ticket was opened from (Alerts, Map, Work); a deep link falls back to Work.
  const canGoBack = useCanGoBack();
  const queryClient = useQueryClient();
  const geo = useGeolocation({ auto: true });
  const online = useOnlineStatus();

  const [comment, setComment] = useState('');
  const [images, setImages] = useState<PendingImage[]>([]);
  const imagesRef = useRef(0);
  imagesRef.current = images.length;
  const [formError, setFormError] = useState<Msg | null>(null);
  const [notice, setNotice] = useState<Msg | null>(null);
  const [sheet, setSheet] = useState<RoleActionId | null>(null);
  // The inbox the ticket was opened from (`?as=`), else the user's first; null = none of the five roles.
  const { as } = useSearch({ strict: false }) as { as?: string };
  const myInboxes = inboxRoles(getSessionUser()?.roles);
  const inbox: InboxRole | null = myInboxes.find((r) => r === as) ?? myInboxes[0] ?? null;
  // Engineers, and users without an inbox role (as before), get the field update form.
  const fieldForm = inbox === 'engineer' || inbox === null;

  const { data: ticket, isLoading, error } = useQuery({
    queryKey: ['ticket', ticketUid],
    queryFn: () => getTicket(ticketUid),
    enabled: !!ticketUid,
    ...LIVE_TICKET_QUERY,
  });

  const { data: timeline } = useQuery({
    queryKey: ['timeline', ticketUid],
    queryFn: () => getTimeline(ticketUid),
    enabled: !!ticketUid,
    ...LIVE_TICKET_QUERY,
  });

  // Opening a ticket clears its alerts for this officer (alert-reads.ts), once it loads.
  const loaded = !!ticket;
  useEffect(() => {
    if (!loaded || !ticketUid) return;
    let alive = true;
    listNotifications({ limit: 50 })
      .then((page) => {
        if (!alive || !page.items.some((i) => i.ticket_uid === ticketUid)) return;
        markTicketRead(getSessionUser()?.username, page.items, ticketUid);
        notifyAlertsChanged();
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [loaded, ticketUid]);

  // Release object URLs when the component goes away or the list changes.
  useEffect(() => {
    return () => images.forEach((i) => URL.revokeObjectURL(i.preview));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateMutation = useMutation({
    mutationFn: async (action: FieldAction) => {
      if (!ticketUid) throw new MsgError('detail.err.missingTicket');
      // Read now: a 401 whose refresh fails clears the session mid-request.
      const user = getSessionUser()?.username ?? '';
      if (action === 'need_support') {
        // No status mapping and not queueable: it is a workflow event, online only.
        if (!online) throw new MsgError('detail.err.needOnline');
        // It acts on the state the queued updates are about to change.
        if (await hasQueuedForTicket(ticketUid, user)) throw new MsgError('detail.err.pendingFirst');
        await runTicketAction(ticketUid, action, comment.trim() || undefined);
        return 'support' as const;
      }
      if (action === 'upload_evidence') {
        // Photos -> upload -> register -> action; queued (blobs kept) offline or on a lapsed session.
        const { outcome } = await submitEvidence(
          {
            hasQueued: hasQueuedForTicket,
            upload: (file, uid) => uploadImage(file, uid),
            register: registerEvidence,
            act: runEvidenceAction,
            remove: deleteImage,
            enqueue: enqueueMutation,
          },
          { uid: ticketUid, photos: images.map((i) => i.file), user, comment: comment.trim() || undefined },
        );
        return outcome === 'saved' ? ('evidence' as const) : outcome;
      }
      if (!geo.isFresh || typeof geo.lat !== 'number' || typeof geo.lng !== 'number') {
        throw new MsgError('detail.err.needGps');
      }

      const noteKey = actionButtons([{ action }])[0]?.noteKey ?? null;

      // buildActionUpdate stamps a fresh client_request_id: a queued replay
      // carries the same key and the server applies it once.
      const request = buildActionUpdate(action, {
        actor: getActor(),
        note: comment.trim() || (noteKey ? t(noteKey) : undefined),
        lat: geo.lat,
        lng: geo.lng,
      });

      // Uploads evidence, then sends; offline or a lapsed session queues the
      // update (photos as blobs) and a ticket with updates already waiting
      // queues behind them. See lib/submit-update.ts.
      const { outcome } = await submitStatusUpdate(
        {
          hasQueued: hasQueuedForTicket,
          upload: (file, uid) => uploadImage(file, uid),
          patch: sendStatusRequest,
          remove: deleteImage,
          enqueue: enqueueMutation,
        },
        {
          uid: ticketUid,
          request: statusUpdateRequest(ticketUid, request),
          photos: images.map((i) => i.file),
          user,
        },
      );
      return outcome;
    },
    onSuccess: (saved) => {
      setComment('');
      images.forEach((i) => URL.revokeObjectURL(i.preview));
      setImages([]);
      setFormError(null);
      setNotice(
        msgOf(
          saved === 'queued'
            ? 'detail.notice.queued'
            : saved === 'queuedLocked'
            ? 'offline.locked'
            : saved === 'queuedAuth'
              ? 'detail.notice.queuedAuth'
              : saved === 'support'
              ? 'detail.notice.supportRequested'
              : saved === 'evidence'
              ? 'detail.notice.evidenceSaved'
              : 'detail.notice.saved',
        ),
      );
      queryClient.invalidateQueries({ queryKey: ['ticket', ticketUid] });
      queryClient.invalidateQueries({ queryKey: ['timeline', ticketUid] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      geo.getPosition();
    },
    onError: (err: Error) => {
      setNotice(null);
      if (isTicketLocked(err)) {
        // Show the server's bilingual text and refetch so the lock indicator appears.
        queryClient.invalidateQueries({ queryKey: ['ticket', ticketUid] });
        setFormError(msgOf(err));
        return;
      }
      const stale = staleConflictMessage(err);
      if (stale) {
        // The ticket changed under us: refetch so the buttons match the server.
        queryClient.invalidateQueries({ queryKey: ['ticket', ticketUid] });
        queryClient.invalidateQueries({ queryKey: ['timeline', ticketUid] });
        setFormError(stale);
        return;
      }
      setFormError(msgOf(err));
    },
  });

  const handleCapture = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.multiple = true;
    input.setAttribute('aria-label', t('detail.addPhotoAria'));
    input.onchange = (e) => {
      const files = Array.from((e.target as HTMLInputElement).files ?? []);
      // City Help registers at most 10 evidence photos per call: never offer more.
      const room = Math.max(0, MAX_EVIDENCE_PHOTOS - imagesRef.current);
      const next = files.slice(0, room).map((file) => ({ file, preview: URL.createObjectURL(file) }));
      setImages((prev) => [...prev, ...next]);
    };
    input.click();
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      URL.revokeObjectURL(prev[index]!.preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const back = (
    <NavbarBackLink component="button" type="button" text={t('detail.back')} showText onClick={() => (canGoBack ? router.history.back() : navigate({ to: '/tickets' }))} />
  );

  if (isLoading) {
    return (
      <div className="pb-4">
        <Block strong inset className="opacity-40" style={{ height: 120 }} />
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="pb-4">
        <Block className="!mb-0">{back}</Block>
        <Block strong inset>
          <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>
            {error ? t('detail.loadError', { message: (error as Error).message }) : t('detail.notFound')}
          </p>
        </Block>
      </div>
    );
  }

  const detail: TicketDetail = ticket;
  const locked = detail.is_locked === true;
  // A locked ticket accepts no field updates (the server would 409 every one).
  const buttons = locked || !fieldForm ? [] : actionButtons(detail.available_actions);
  const roleActions = locked || fieldForm || !inbox ? [] : mainActions(inbox, detail).flatMap((a) => (a.kind === 'role' ? [a] : []));
  const deviceState = { online, gpsFresh: geo.isFresh, photos: images.length };
  const blockedReasons = buttons.flatMap((b) => {
    const missing = missingRequirements(b, deviceState);
    if (missing.length === 0) return [];
    const items = missing.map((k) => t(k)).join(t('detail.req.and'));
    return [{ action: b.action, text: t('detail.blockedBy', { action: t(b.labelKey), items }) }];
  });
  const gpsLabel = geo.fix
    ? `${formatCoords(geo.fix.lat, geo.fix.lng)}${geo.accuracy ? ` (±${Math.round(geo.accuracy)} m)` : ''} · ${formatFixAge(geo.ageMs)}`
    : t('detail.gpsNone');
  const statusClass = STATUS_CLASS[detail.status ?? ''] ?? STATUS_CLASS.default;

  return (
    <div className="pb-4">
      <Block className="!mb-0">{back}</Block>

      {/* Header */}
      <Block strong inset>
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex items-center rounded-full px-3 py-1 text-[13px] leading-none font-semibold ${statusClass}`}>
            {statusLabel(detail.status ?? '', lang)}
          </span>
          <span className="text-sm opacity-60">{detail.ticket_uid}</span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold leading-tight">{detail.title}</h1>
        {(() => {
          const ai = aiDetection(detail.description);
          if (ai) return <p className="opacity-70">{t('detail.aiSeen', { what: ai.what, when: formatDateTime(ai.at, lang) })}</p>;
          return detail.description ? <p className="opacity-70">{detail.description}</p> : null;
        })()}
        <div className="mt-2 flex flex-wrap gap-x-3 text-sm opacity-60">
          {detail.workflow_state && <span>{t('detail.stage', { value: stateLabel(detail.workflow_state, lang) })}</span>}
          {detail.source && <span>{t('detail.source', { value: sourceLabel(detail.source, lang) })}</span>}
          {detail.assigned_to && <span>{t('detail.assigned', { value: detail.assigned_to })}</span>}
          {detail.jira_issue_key && <span>{t('detail.jira', { value: detail.jira_issue_key })}</span>}
        </div>
      </Block>

      {locked && (
        <Block strong inset role="status" data-testid="ticket-locked" className="flex items-center gap-2">
          <Lock size={16} aria-hidden="true" style={{ color: 'var(--warn, #f59e0b)', flexShrink: 0 }} />
          <span className="text-sm">{t('detail.locked')}</span>
        </Block>
      )}

      {(detail.sla_deadline || (detail.lat !== null && detail.lng !== null)) && (
        <List strong inset dividers>
          {/* SLA */}
          {detail.sla_deadline && (
            <ListItem
              media={detail.sla_breached
                ? <AlertTriangle size={18} aria-hidden="true" style={{ color: 'var(--danger)' }} />
                : <Clock size={18} aria-hidden="true" style={{ color: 'var(--cyan)' }} />}
              title={t('detail.sla')}
              after={
                <span className="whitespace-normal text-right text-sm" style={{ color: detail.sla_breached ? 'var(--danger)' : undefined }}>
                  {t(detail.sla_breached ? 'detail.slaBreached' : 'detail.slaDue', { when: formatDateTime(detail.sla_deadline, lang) || '—' })}
                </span>
              }
            />
          )}
          {/* Location */}
          {detail.lat !== null && detail.lng !== null && (
            <ListItem
              link
              linkComponent="a"
              linkProps={{ target: '_blank', rel: 'noreferrer', 'aria-label': `${t('detail.location')}: ${t('detail.openMaps')}` }}
              href={`https://maps.google.com/?q=${detail.lat},${detail.lng}`}
              media={<MapPin size={18} aria-hidden="true" style={{ color: 'var(--cyan)' }} />}
              title={<span className="whitespace-normal [overflow-wrap:anywhere]">{placeLabel(detail.location_desc) || formatCoords(detail.lat, detail.lng)}</span>}
              subtitle={t('detail.location')}
              after={<span className="shrink-0 whitespace-nowrap">{t('detail.openMaps')}</span>}
            />
          )}
        </List>
      )}

      {detail.camera_id && <CameraCard ticketId={detail.id} />}

      {/* Existing evidence */}
      {detail.image_urls && detail.image_urls.length > 0 && (
        <>
          <BlockTitle>{t('detail.attachedImages')}</BlockTitle>
          <Block strong inset>
            <div className="flex flex-wrap gap-2">
              {detail.image_urls.map((url) => (
                <EvidenceImage key={url} url={url} />
              ))}
            </div>
          </Block>
        </>
      )}

      {/* Update form */}
      {buttons.length > 0 && (
        <>
          <BlockTitle>{t('detail.updateTitle')}</BlockTitle>

          {/* GPS */}
          <List strong inset>
            <ListItem
              media={<MapPin size={18} aria-hidden="true" style={{ color: geo.isFresh ? 'var(--cyan)' : 'var(--ink-dim)' }} />}
              title={<span className="whitespace-normal text-sm">{gpsLabel}</span>}
              after={
                <Button data-testid="ticket-gps-get" onClick={() => geo.getPosition()} rounded tonal disabled={geo.loading} className="!w-auto !h-11 px-4">
                  {geo.loading ? t('detail.gpsLocating') : t('detail.gpsGet')}
                </Button>
              }
            />
          </List>
          {geo.error && (
            <Block className="!my-2"><p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>{tm(geo.error)}</p></Block>
          )}
          {!geo.isFresh && !geo.error && (
            <Block className="!my-2"><p className="text-sm opacity-60">{t('detail.gpsHint')}</p></Block>
          )}

          {/* Comment */}
          <List strong inset>
            <ListInput
              type="textarea"
              inputId="update-comment"
              label={t('detail.comment')}
              value={comment}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setComment(clampNote(e.target.value))}
              maxLength={MAX_NOTE_LENGTH}
              placeholder={t('detail.commentPlaceholder')}
              inputClassName="!h-20 resize-none"
              info={
                <span
                  id="update-comment-counter"
                  data-testid="comment-counter"
                  className="block text-right"
                  style={{ color: comment.length >= MAX_NOTE_LENGTH ? 'var(--danger)' : undefined }}
                >
                  {noteCounter(comment)}
                </span>
              }
            />
          </List>

          {/* Evidence */}
          <Block strong inset>
            <div className="flex items-center gap-3">
              <Button
                data-testid="ticket-add-photo"
                onClick={handleCapture}
                rounded
                tonal
                disabled={images.length >= MAX_EVIDENCE_PHOTOS}
                className="!w-auto !h-11 gap-1.5 px-4"
              >
                <Camera size={16} aria-hidden="true" /> {t('detail.addPhoto')}
              </Button>
              <span className="text-sm opacity-60">
                {images.length >= MAX_EVIDENCE_PHOTOS
                  ? t('detail.photoLimit', { max: MAX_EVIDENCE_PHOTOS })
                  : images.length > 0 ? t('detail.photosAttached', { count: images.length }) : t('detail.photosOptional')}
              </span>
            </div>
            {images.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {images.map((img, index) => (
                  <div key={img.preview} className="relative">
                    <img
                      src={img.preview}
                      alt={t('detail.evidenceN', { n: index + 1 })}
                      className="h-20 w-20 rounded-2xl object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      aria-label={t('detail.removePhoto', { n: index + 1 })}
                      className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-0 p-0 text-white"
                      style={{ background: 'var(--danger)' }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Block>

          {formError && (
            <Block className="!my-2"><p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>{tm(formError)}</p></Block>
          )}
          {notice && (
            <Block className="!my-2"><p role="status" className="text-sm" style={{ color: 'var(--safe, #34d399)' }}>{tm(notice)}</p></Block>
          )}

          <Block inset className="flex flex-wrap gap-3">
            {buttons.map((b) => {
              const blocked = missingRequirements(b, deviceState).length > 0;
              return (
                <div key={b.action} className="min-w-[40%] flex-1">
                  <Button
                    data-testid={b.testId}
                    onClick={() => updateMutation.mutate(b.action)}
                    disabled={blocked || updateMutation.isPending}
                    large
                    rounded
                    tonal={b.action === 'need_support' || b.action === 'upload_evidence'}
                  >
                    {updateMutation.isPending && updateMutation.variables === b.action ? t('detail.saving') : t(b.labelKey)}
                  </Button>
                </div>
              );
            })}
          </Block>
          {blockedReasons.length > 0 && (
            <Block className="!mt-0">
              <ul data-testid="ticket-blocked-reasons" className="m-0 list-none p-0">
                {blockedReasons.map((r) => (
                  <li key={r.action} className="mt-1 flex items-start gap-1.5 text-sm leading-snug" style={{ color: 'var(--warn)' }}>
                    <AlertCircle size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}
        </>
      )}
      {/* Dispatch, review and supervision actions */}
      {!fieldForm && (
        <>
          {notice && (
            <Block className="!my-2"><p role="status" className="text-sm" style={{ color: 'var(--safe, #34d399)' }}>{tm(notice)}</p></Block>
          )}
          {roleActions.length > 0 && (
            <Block inset className="flex flex-wrap gap-3">
              {roleActions.map((a) => (
                <div key={a.id} className="min-w-[40%] flex-1">
                  <Button data-testid={a.testId} onClick={() => setSheet(a.id)} large rounded tonal={a.danger}>
                    {t(a.labelKey)}
                  </Button>
                </div>
              ))}
            </Block>
          )}
          <RoleSheet
            action={sheet}
            ticket={detail}
            onClose={() => setSheet(null)}
            onDone={(id) => {
              setSheet(null);
              setNotice(msgOf(DONE_NOTICE[id]));
              queryClient.invalidateQueries({ queryKey: ['ticket', ticketUid] });
              queryClient.invalidateQueries({ queryKey: ['timeline', ticketUid] });
              queryClient.invalidateQueries({ queryKey: ['tickets'] });
            }}
          />
        </>
      )}

      {/* Activity / comments */}
      <BlockTitle>
        {t('detail.activity')} · {t('detail.entries', { count: timeline?.length ?? 0 })}
      </BlockTitle>
      {!timeline || timeline.length === 0 ? (
        <Block strong inset><p className="text-sm opacity-60">{t('detail.noActivity')}</p></Block>
      ) : (
        <List strong inset dividers data-testid="timeline" component="ol">
          {timeline.map((event) => (
            <ListItem
              key={event.id}
              title={<span className="whitespace-normal">{eventLabel(event.event_type, lang)}</span>}
              after={<span className="text-sm">{formatDateTime(event.created_at, lang) || '—'}</span>}
              subtitle={
                <span className="whitespace-normal">
                  {event.actor || t('detail.system')}
                  {event.old_status && event.new_status ? ` · ${anyStateLabel(event.old_status, lang)} → ${anyStateLabel(event.new_status, lang)}` : ''}
                </span>
              }
              text={event.note ? <span className="whitespace-normal">{event.note}</span> : undefined}
            />
          ))}
        </List>
      )}
    </div>
  );
}
