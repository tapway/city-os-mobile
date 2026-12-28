/**
 * The Alerts list: Today and Earlier, action alerts first, unread per officer.
 *
 * Presentational so it renders in unit tests; the page owns loading, read
 * receipts and navigation.
 */
import { BlockTitle, List } from 'konsta/react';
import { isActionAlert, type AlertSectionKey } from '../lib/alert-kinds';
import type { NotificationItem } from '../lib/notifications-api';
import type { SwipeSide } from '../lib/swipe';
import { SwipeRow } from './swipe-row';
import { formatDateTime } from '../i18n/format';
import { useLang } from '../i18n/react';

export interface AlertListProps {
  sections: { key: AlertSectionKey; items: NotificationItem[] }[];
  isRead: (item: NotificationItem) => boolean;
  onOpen: (item: NotificationItem) => void;
  /** Left marks read, right marks unread. */
  onSwipe: (item: NotificationItem, side: SwipeSide) => void;
}

const SECTION_KEY = { today: 'alerts.today', earlier: 'alerts.earlier' } as const;

export function AlertList({ sections, isRead, onOpen, onSwipe }: AlertListProps) {
  const { t, lang } = useLang();

  const row = (item: NotificationItem) => {
    const read = isRead(item);
    const action = isActionAlert(item.kind);
    const title = lang === 'ms' ? (item.title_bm || item.title_en) : (item.title_en || item.title_bm);
    const body = lang === 'ms' ? (item.body_bm || item.body_en) : (item.body_en || item.body_bm);
    return (
      <li key={item.id} className="alert-row">
        <SwipeRow
          left={{ label: t('alerts.swipeRead'), tone: 'neutral' }}
          right={{ label: t('alerts.swipeUnread'), tone: 'neutral' }}
          onSwipe={(side) => onSwipe(item, side)}
        >
          <button
            type="button"
            data-testid={read ? 'notification-item' : 'notification-item-unread'}
            data-action={action ? 'true' : undefined}
            aria-label={item.ticket_uid ? t('alerts.openTicket', { uid: item.ticket_uid }) : undefined}
            onClick={() => onOpen(item)}
            className="block w-full px-4 py-3 text-left"
          >
            <div className="flex items-center gap-2">
              {!read && <span aria-hidden="true" data-testid="notification-unread-dot" className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />}
              <span className="font-semibold">{title || item.kind}</span>
            </div>
            {body && <div className="mt-1 text-[15px] opacity-70">{body}</div>}
            <div className="mt-1 flex items-center gap-2 text-sm">
              <span className="opacity-50">{formatDateTime(item.created_at, lang)}</span>
              {action && !read && <span className="alert-needs-action">{t('alerts.needsAction')}</span>}
            </div>
          </button>
        </SwipeRow>
      </li>
    );
  };

  return (
    <>
      {sections.map((s) => (
        <section key={s.key} aria-labelledby={`alerts-section-${s.key}`}>
          <BlockTitle id={`alerts-section-${s.key}`} data-testid={`alerts-section-${s.key}`}>{t(SECTION_KEY[s.key])}</BlockTitle>
          <List strong inset>{s.items.map(row)}</List>
        </section>
      ))}
    </>
  );
}
