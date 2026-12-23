import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router';
import { SelectSheet, alphabetical } from './select-sheet';
import { useMutation, useQuery } from '@tanstack/react-query';
import { MapPin, Camera, X, Copy, Cctv } from 'lucide-react';
import { Block, BlockTitle, Button, List, ListInput, NavbarBackLink, Segmented, SegmentedButton } from 'konsta/react';
import { createTicket, dedupCheck, listCameraOptions, listIncidentTypes, uploadImage } from '../lib/help-api';
import { CameraPicker } from './camera-picker';
import type { CameraChoice } from '../lib/camera-options';
import { useGeolocation, formatFixAge } from '../hooks/useGeolocation';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLang } from '../i18n/react';
import { problemReport } from '../lib/app-info';
import { incidentTypeLabel } from '../i18n/labels';
import { MsgError, msgOf, type Msg, type MessageKey } from '../i18n';
import { formatCoords } from '../lib/coords';
import { dedupKey, nearbyDuplicate } from '../lib/dedup-nearby';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { getSessionUser } from '../lib/auth';
import { clearDraft, loadDraft, saveDraft, type ReportDraft } from '../lib/report-draft';

const URGENCY_KEYS: Record<'low' | 'medium' | 'high' | 'critical', MessageKey> = {
  low: 'priority.LOW',
  medium: 'priority.MEDIUM',
  high: 'priority.HIGH',
  critical: 'priority.CRITICAL',
};

interface PendingImage {
  file: File;
  preview: string;
}

/** The box grows with its text instead of scrolling inside (Safari has no field-sizing yet). */
function growToFit(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

const asFile = (b: Blob) => (b instanceof File ? b : new File([b], 'photo.jpg', { type: b.type }));

export function CreateTicketPage() {
  const { t, tm, lang } = useLang();
  const navigate = useNavigate();
  const router = useRouter();
  // Cancel returns to wherever the report was opened from; a deep link falls back to Work.
  const canGoBack = useCanGoBack();
  const geo = useGeolocation({ auto: true });
  const online = useOnlineStatus();

  // Profile's Report A Problem opens /create-ticket?problem=1 with version and device filled in.
  const [problem] = useState(() =>
    new URLSearchParams(window.location.search).has('problem')
      ? problemReport(__APP_VERSION__, window.location.host, navigator.userAgent)
      : null,
  );
  const [title, setTitle] = useState(problem?.title ?? '');
  const [description, setDescription] = useState(problem?.description ?? '');
  const [incidentTypeCode, setIncidentTypeCode] = useState('');
  const [urgency, setUrgency] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [images, setImages] = useState<PendingImage[]>([]);
  const [error, setError] = useState<Msg | null>(null);
  const [camera, setCamera] = useState<CameraChoice['camera'] | null>(null);
  const [picking, setPicking] = useState(false);

  // The unsent report is kept on the phone (report-draft.ts) until Submit or Discard. Profile's Report A Problem starts fresh.
  const user = getSessionUser()?.username ?? null;
  const keepsDraft = !!user && !problem;
  const [draftLoaded, setDraftLoaded] = useState(!keepsDraft);
  const [restored, setRestored] = useState(false);
  const fill = (d: ReportDraft) => {
    setTitle(d.title);
    setDescription(d.description);
    setIncidentTypeCode(d.incidentTypeCode);
    setUrgency(d.urgency);
    setReporterName(d.reporterName);
    setReporterContact(d.reporterContact);
    setCamera(d.camera);
    setImages(d.photos.map((p) => ({ file: asFile(p), preview: URL.createObjectURL(p) })));
  };
  useEffect(() => {
    if (!keepsDraft) return;
    let alive = true;
    loadDraft(user!)
      .then((d) => {
        if (!alive) return;
        if (d) {
          fill(d);
          setRestored(true);
        }
      })
      .catch(() => undefined)
      .finally(() => alive && setDraftLoaded(true));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const draft: ReportDraft = { title, description, incidentTypeCode, urgency, reporterName, reporterContact, camera, photos: images.map((i) => i.file) };
  const latest = useRef(draft);
  latest.current = draft;
  // Off until the stored draft is loaded (so the empty form can't overwrite it), and after Submit.
  const saving = useRef(false);
  saving.current = keepsDraft && draftLoaded;
  useEffect(() => {
    if (!saving.current) return;
    const id = setTimeout(() => void saveDraft(user!, latest.current).catch(() => undefined), 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftLoaded, title, description, incidentTypeCode, urgency, reporterName, reporterContact, camera, images]);
  // Leaving (a tab, Cancel) saves at once, so the last keystrokes are kept.
  useEffect(
    () => () => {
      if (saving.current) void saveDraft(user!, latest.current).catch(() => undefined);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const discard = () => {
    images.forEach((i) => URL.revokeObjectURL(i.preview));
    fill({ title: '', description: '', incidentTypeCode: '', urgency: 'medium', reporterName: '', reporterContact: '', camera: null, photos: [] });
    setRestored(false);
    if (user) void clearDraft(user).catch(() => undefined);
  };

  // Null until City Help ships the camera list (tapway/city-help-2.0#416): the CCTV button stays hidden.
  const { data: cameraOptions } = useQuery({
    queryKey: ['camera-options'],
    queryFn: listCameraOptions,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const gpsPoint = geo.lat !== null && geo.lng !== null ? { lat: geo.lat, lng: geo.lng } : null;
  // A picked camera replaces GPS as the report's location.
  const place = camera ? { lat: camera.lat, lng: camera.lng } : gpsPoint;

  const { data: incidentTypes, error: typesError } = useQuery({
    queryKey: ['incident-types'],
    queryFn: listIncidentTypes,
  });

  // Warn about an existing ticket nearby. Debounced; a failed check shows nothing and never blocks Submit.
  const check = dedupKey(incidentTypeCode, place?.lat ?? null, place?.lng ?? null);
  const checkId = check ? `${check.code}|${check.lat}|${check.lng}` : '';
  const settledId = useDebouncedValue(checkId, 500);
  const { data: dedup } = useQuery({
    queryKey: ['dedup', settledId],
    queryFn: () => dedupCheck(check!.lat, check!.lng, check!.code),
    enabled: !!check && settledId === checkId && online,
    retry: false,
    staleTime: 60_000,
  });
  const duplicate = check && settledId === checkId ? nearbyDuplicate(dedup) : null;

  const typeOptions = alphabetical(
    (incidentTypes || []).map((it) => ({ value: it.code, label: incidentTypeLabel(it, lang) })),
    lang,
  );

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new MsgError('create.err.title');
      const at = camera ?? (geo.isFresh ? gpsPoint : null);
      if (!at) throw new MsgError('detail.err.needGps');
      if (!online) throw new MsgError('create.err.offline');

      const uploaded = await Promise.all(images.map((i) => uploadImage(i.file)));

      return createTicket({
        title: title.trim(),
        description: description.trim() || undefined,
        source: 'mobile',
        lat: at.lat,
        lng: at.lng,
        camera_id: camera?.camera_code,
        urgency,
        incident_type_code: incidentTypeCode || undefined,
        reporter_name: reporterName.trim() || undefined,
        reporter_contact: reporterContact.trim() || undefined,
        reporting_method: 'mobile',
        image_urls: uploaded.length ? uploaded.map((u) => u.url) : undefined,
      });
    },
    onSuccess: (ticket) => {
      saving.current = false;
      if (keepsDraft) void clearDraft(user!).catch(() => undefined);
      images.forEach((i) => URL.revokeObjectURL(i.preview));
      setImages([]);
      if (ticket?.ticket_uid) {
        navigate({ to: '/tickets/$id', params: { id: ticket.ticket_uid }, replace: true });
      } else {
        navigate({ to: '/tickets' });
      }
    },
    onError: (err: Error) => setError(msgOf(err)),
  });

  const handleCapture = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.multiple = true;
    input.onchange = (e) => {
      const files = Array.from((e.target as HTMLInputElement).files ?? []);
      setImages((prev) => [...prev, ...files.map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
    };
    input.click();
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      URL.revokeObjectURL(prev[index]!.preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const canSubmit = Boolean(title.trim()) && (!!camera || geo.isFresh) && online;

  const colors = { strongBgIos: 'bg-black/5 dark:bg-ios-dark-surface-1', strongHighlightBgIos: 'bg-white dark:bg-primary', strongBgMaterial: 'bg-md-light-surface-variant dark:bg-md-dark-surface-variant', strongHighlightBgMaterial: 'bg-md-light-secondary-container dark:bg-md-dark-secondary-container' };

  return (
    <div className="pb-4">
      <Block className="!mb-0">
        <NavbarBackLink component="button" type="button" text={t('create.cancel')} showText onClick={() => (canGoBack ? router.history.back() : navigate({ to: '/tickets' }))} />
      </Block>

      <Block className="!mb-2">
        <h1 className="m-0 text-3xl font-bold leading-tight">{t('create.title')}</h1>
      </Block>
      {restored && (
        <Block strong inset role="status" data-testid="draft-restored" className="flex items-center justify-between gap-3">
          <span className="text-sm">{t('create.draftRestored')}</span>
          <Button inline tonal small rounded className="!h-11 shrink-0 !px-4" onClick={discard} data-testid="draft-discard">
            {t('create.draftDiscard')}
          </Button>
        </Block>
      )}

      <BlockTitle>{t('create.location')}</BlockTitle>
      <Block strong inset>
        {camera ? (
          <div className="flex items-center gap-3" data-testid="cctv-chosen">
            <Cctv size={22} aria-hidden="true" className="text-primary shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{camera.name}</div>
              <div className="text-sm ink-muted">
                {t('cctv.from', { code: camera.camera_code })} · <span className="num">{formatCoords(camera.lat, camera.lng)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCamera(null)}
              aria-label={t('cctv.useGps')}
              data-testid="cctv-clear"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        ) : (
        <>
        <div className="mb-3 flex items-center gap-2 text-sm opacity-70">
          <MapPin size={16} aria-hidden="true" className={geo.isFresh ? 'text-primary' : 'opacity-50'} />
          <span>
            {geo.fix
              ? `${formatCoords(geo.fix.lat, geo.fix.lng)}${geo.accuracy ? ` (±${Math.round(geo.accuracy)} m)` : ''} · ${formatFixAge(geo.ageMs)}`
              : t('create.noGps')}
          </span>
        </div>
        <Button rounded tonal onClick={() => geo.getPosition()} disabled={geo.loading} className="!h-11">
          {geo.loading ? t('detail.gpsLocating') : t('detail.gpsGet')}
        </Button>
        {cameraOptions && cameraOptions.length > 0 && (
          <Button rounded tonal onClick={() => setPicking(true)} className="!mt-2 !h-11 gap-2" data-testid="cctv-open">
            <Cctv size={16} aria-hidden="true" /> {t('cctv.choose')}
          </Button>
        )}
        {geo.error && <p role="alert" className="mt-2 text-sm" style={{ color: 'var(--danger)' }}>{tm(geo.error)}</p>}
        </>
        )}
      </Block>
      {cameraOptions && cameraOptions.length > 0 && (
        <CameraPicker
          opened={picking}
          cameras={cameraOptions}
          fix={gpsPoint}
          onClose={() => setPicking(false)}
          onPick={(c) => {
            setCamera(c);
            setPicking(false);
          }}
        />
      )}

      <BlockTitle>{t('create.details')}</BlockTitle>
      <List strong inset>
        <ListInput
          inputId="incident-title"
          label={<label htmlFor="incident-title">{t('create.titleLabel')}</label>}
          value={title}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
          placeholder={t('create.titlePlaceholder')}
        />
        <ListInput
          type="textarea"
          inputId="incident-description"
          label={<label htmlFor="incident-description">{t('create.description')}</label>}
          value={description}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => {
            setDescription(e.target.value);
            growToFit(e.target);
          }}
          inputClassName="grow-text"
          placeholder={t('create.descriptionPlaceholder')}
        />
        <SelectSheet
          id="incident-type"
          label={t('create.type')}
          placeholder={t('create.selectType')}
          value={incidentTypeCode}
          onChange={setIncidentTypeCode}
          groups={[{ label: t('create.type'), options: typeOptions }]}
        />
      </List>
      {duplicate && (
        <Block strong inset role="status" data-testid="dedup-warning" className="flex items-center justify-between gap-3">
          <span className="inline-flex items-start gap-2 text-sm">
            <Copy size={18} aria-hidden="true" className="ink-warn mt-0.5 shrink-0" />
            {t('create.dedup', { title: duplicate.title || duplicate.ticket_uid, distance: Math.round(duplicate.distance_m) })}
          </span>
          <Button
            inline
            tonal
            small
            rounded
            className="!h-11 shrink-0 !px-4"
            data-testid="dedup-view"
            onClick={() => navigate({ to: '/tickets/$id', params: { id: duplicate.ticket_uid } })}
          >
            {t('create.dedupView')}
          </Button>
        </Block>
      )}
      {typesError && (
        <p role="alert" className="mx-4 text-sm" style={{ color: 'var(--danger)' }}>
          {t('create.typesError', { message: (typesError as Error).message })}
        </p>
      )}

      <BlockTitle>{t('create.urgency')}</BlockTitle>
      <Segmented strong rounded colors={colors} role="group" aria-label={t('create.urgency')} className="!mx-4 !my-3 !w-auto">
        {(['low', 'medium', 'high', 'critical'] as const).map((u) => (
          <SegmentedButton
            key={u}
            active={urgency === u}
            onClick={() => setUrgency(u)}
            aria-pressed={urgency === u}
            className="!min-h-11"
          >
            {t(URGENCY_KEYS[u])}
          </SegmentedButton>
        ))}
      </Segmented>

      <BlockTitle>{t('create.photo')}</BlockTitle>
      <Block strong inset>
        <Button rounded tonal onClick={handleCapture} className="!h-11 gap-2">
          <Camera size={16} aria-hidden="true" /> {t('create.capture')}
        </Button>
        {images.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-3">
            {images.map((img, index) => (
              <div key={img.preview} className="relative">
                <img
                  src={img.preview}
                  alt={t('create.capturedAlt', { n: index + 1 })}
                  className="h-[84px] w-[84px] rounded-xl object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeImage(index)}
                  aria-label={t('detail.removePhoto', { n: index + 1 })}
                  className="absolute -right-3 -top-3 flex h-11 w-11 items-center justify-center bg-transparent p-0"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full text-white" style={{ background: 'var(--danger)' }}>
                    <X size={14} aria-hidden="true" />
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </Block>

      <BlockTitle>{t('create.reporter')}</BlockTitle>
      <List strong inset>
        <ListInput
          inputId="reporter-name"
          label={<label htmlFor="reporter-name">{t('create.reporterName')}</label>}
          value={reporterName}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setReporterName(e.target.value)}
          placeholder={t('create.reporterNamePh')}
        />
        <ListInput
          type="tel"
          inputId="reporter-contact"
          label={<label htmlFor="reporter-contact">{t('create.reporterPhone')}</label>}
          value={reporterContact}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setReporterContact(e.target.value)}
          placeholder={t('create.reporterPhonePh')}
        />
      </List>

      {error && (
        <Block strong inset>
          <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>{tm(error)}</p>
        </Block>
      )}

      <Block>
        <Button rounded large onClick={() => createMutation.mutate()} disabled={!canSubmit || createMutation.isPending}>
          {createMutation.isPending ? t('create.submitting') : t('create.submit')}
        </Button>
      </Block>
    </div>
  );
}
