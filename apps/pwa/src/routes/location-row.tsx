import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { ListItem } from 'konsta/react';
import { getPlace, type TicketDetail } from '../lib/help-api';
import { formatCoords } from '../lib/coords';
import { helpPlace, placeTitle } from '../lib/ticket-text';
import { useLang } from '../i18n/react';

interface Props {
  ticket: Pick<TicketDetail, 'ticket_uid' | 'location_desc' | 'camera_name'>;
  lat: number;
  lng: number;
}

/** Where the ticket is, in words people know. Coordinates only when no name can be found. */
export function LocationRow({ ticket, lat, lng }: Props) {
  const { t } = useLang();
  const own = helpPlace(ticket);
  const q = useQuery({
    queryKey: ['place', ticket.ticket_uid],
    queryFn: () => getPlace(ticket.ticket_uid),
    enabled: !own,
    staleTime: Infinity, // a ticket's place does not change
    retry: false,
  });
  const title = own
    ?? placeTitle(q.data, (road) => t('detail.nearRoad', { road }))
    ?? (q.isLoading ? t('detail.findingRoad') : formatCoords(lat, lng));
  return (
    <ListItem
      link
      linkComponent="a"
      linkProps={{ target: '_blank', rel: 'noreferrer', 'aria-label': `${t('detail.location')}: ${title}. ${t('detail.openMaps')}`, 'data-testid': 'ticket-location' }}
      href={`https://maps.google.com/?q=${lat},${lng}`}
      media={<MapPin size={18} aria-hidden="true" style={{ color: 'var(--cyan)' }} />}
      title={<span className="whitespace-normal [overflow-wrap:anywhere]">{title}</span>}
      subtitle={t('detail.location')}
      after={<span className="shrink-0 whitespace-nowrap">{t('detail.openMaps')}</span>}
    />
  );
}
