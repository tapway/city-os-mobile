/**
 * An AI detection waiting for the Operator (workflow state `intake`, where
 * `confirm` is the next action): the normal Work row plus the detection image,
 * and a swipe to confirm it (right) or void it as a false positive (left).
 *
 * Presentational so it renders in unit tests; the Work screen holds the swipe
 * for Undo (pending-verify.ts) and navigates on tap.
 */
import { ListItem } from 'konsta/react';
import { storageUrl, type TicketListItem } from '../lib/help-api';
import type { InboxRole } from '../lib/work-inbox';
import type { SwipeSide } from '../lib/swipe';
import { useLang } from '../i18n/react';
import { SwipeRow } from './swipe-row';
import { ticketRowParts } from './ticket-row';

/** Camera detections in intake only: "false positive" means nothing for a phone report. */
export function canVerifySwipe(role: InboxRole, ticket: TicketListItem): boolean {
  return role === 'operator' && ticket.workflow_state === 'intake' && (ticket.source ?? '').toUpperCase() === 'AI';
}

export interface VerifyRowProps {
  ticket: TicketListItem;
  role: InboxRole;
  online: boolean;
  now: Date;
  onOpen: () => void;
  onSwipe: (side: SwipeSide) => void;
}

export function VerifyRow({ ticket, role, online, now, onOpen, onSwipe }: VerifyRowProps) {
  const { t, lang } = useLang();
  const image = ticket.image_urls?.[0];
  return (
    <li data-testid="verify-row">
      <SwipeRow
        right={{ label: t('verify.confirm'), tone: 'ok' }}
        left={{ label: t('verify.void'), tone: 'bad' }}
        disabled={!online}
        onSwipe={onSwipe}
      >
        <ListItem
          component="div"
          link
          chevronMaterial={false}
          linkComponent="button"
          linkProps={{ type: 'button', onClick: onOpen, 'data-testid': 'ticket-card' }}
          media={image ? (
            <img
              src={storageUrl(image)}
              alt={t('verify.imageAlt')}
              loading="lazy"
              className="h-14 w-14 shrink-0 rounded-lg object-cover"
            />
          ) : undefined}
          {...ticketRowParts({ ticket, role, now, t, lang })}
        />
      </SwipeRow>
    </li>
  );
}
