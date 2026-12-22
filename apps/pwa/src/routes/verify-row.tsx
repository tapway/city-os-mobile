/**
 * An AI detection waiting in the Operator's Verify stage: the detection image,
 * and a swipe to confirm it (right) or void it as a false positive (left).
 *
 * Presentational so it renders in unit tests; the Work screen holds the swipe
 * for Undo (pending-verify.ts) and navigates on tap.
 */
import { MapPin } from 'lucide-react';
import { storageUrl, type TicketListItem } from '../lib/help-api';
import type { InboxRole } from '../lib/work-inbox';
import type { SwipeSide } from '../lib/swipe';
import { placeLabel } from '../lib/ticket-text';
import { useLang } from '../i18n/react';
import { SwipeRow } from './swipe-row';

export function canVerifySwipe(role: InboxRole, ticket: TicketListItem): boolean {
  return role === 'operator' && ticket.work_stage === 'verify';
}

export interface VerifyRowProps {
  ticket: TicketListItem;
  online: boolean;
  onOpen: () => void;
  onSwipe: (side: SwipeSide) => void;
}

export function VerifyRow({ ticket, online, onOpen, onSwipe }: VerifyRowProps) {
  const { t } = useLang();
  const image = ticket.image_urls?.[0];
  const place = placeLabel(ticket.location_desc);
  return (
    <li data-testid="verify-row">
      <SwipeRow
        right={{ label: t('verify.confirm'), tone: 'ok' }}
        left={{ label: t('verify.void'), tone: 'bad' }}
        disabled={!online}
        onSwipe={onSwipe}
      >
        <button type="button" data-testid="ticket-card" onClick={onOpen} className="flex w-full items-center gap-3 px-4 py-3 text-left">
          {image && (
            <img
              src={storageUrl(image)}
              alt={t('verify.imageAlt')}
              loading="lazy"
              className="h-14 w-14 shrink-0 rounded-lg object-cover"
            />
          )}
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[17px] font-medium leading-snug">{ticket.title}</span>
            {place && (
              <span className="mt-0.5 flex items-center gap-1 text-sm ink-muted">
                <MapPin size={14} aria-hidden="true" />
                {place}
              </span>
            )}
            <span className="num mt-0.5 block text-sm ink-muted">{ticket.ticket_uid}</span>
          </span>
        </button>
      </SwipeRow>
    </li>
  );
}
