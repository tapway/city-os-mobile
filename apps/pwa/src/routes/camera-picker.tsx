import { useState } from 'react';
import { Camera, X } from 'lucide-react';
import { Link, List, ListItem, Navbar, Popup, Searchbar } from 'konsta/react';
import type { CameraOption } from '../lib/help-api';
import { cameraChoices, type CameraChoice } from '../lib/camera-options';
import { formatCoords } from '../lib/coords';
import { useLang } from '../i18n/react';

interface Props {
  opened: boolean;
  cameras: CameraOption[];
  fix: { lat: number; lng: number } | null;
  onClose: () => void;
  onPick: (camera: CameraChoice['camera']) => void;
}

/** Choose a CCTV to fill the report's location: search, nearest first, offline marked. */
export function CameraPicker({ opened, cameras, fix, onClose, onPick }: Props) {
  const { t } = useLang();
  const [query, setQuery] = useState('');
  const list = cameraChoices(cameras, query, fix);
  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <Popup opened={opened} onBackdropClick={close}>
      <Navbar
        title={t('cctv.title')}
        subtitle={fix ? t('cctv.nearestFirst') : undefined}
        left={
          <Link iconOnly onClick={close} aria-label={t('cctv.close')}>
            <X />
          </Link>
        }
      />
      <Searchbar
        value={query}
        placeholder={t('cctv.search')}
        onInput={(e: { target: HTMLInputElement }) => setQuery(e.target.value)}
        onClear={() => setQuery('')}
      />
      <List dividers className="!my-0" data-testid="cctv-list">
        {list.map(({ camera, km, online }) => (
          <ListItem
            key={camera.camera_code}
            link
            chevronMaterial={false}
            onClick={() => {
              setQuery('');
              onPick(camera);
            }}
            media={<Camera size={22} aria-hidden="true" className={online ? 'text-primary' : 'ink-muted'} />}
            title={<span className="whitespace-normal">{camera.name}</span>}
            subtitle={
              <span>
                <span className="num">{camera.camera_code}</span>
                {camera.area_code ? ` · ${camera.area_code}` : ''}
              </span>
            }
            text={<span className="num">{formatCoords(camera.lat, camera.lng)}</span>}
            after={
              <span className="text-right text-sm">
                {km !== null && <span className="num">{t('cctv.km', { km: km.toFixed(1) })}</span>}
                {!online && <span className="block ink-bad">{t('cctv.offline')}</span>}
              </span>
            }
          />
        ))}
        {list.length === 0 && <ListItem title={t('cctv.none')} subtitle={t('cctv.noneHint')} />}
      </List>
    </Popup>
  );
}
