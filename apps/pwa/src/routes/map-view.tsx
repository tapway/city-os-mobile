import { useEffect, useRef } from 'react';
import { LngLatBounds, Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { KL_CENTRE, type Pin } from '../lib/map-pins';
import { getTheme } from '../lib/theme';

// MapLibre 6 looks for its worker next to its own file, which the bundler renames: point it at the copy Vite emits.
setWorkerUrl(workerUrl);

/** Keyless OpenFreeMap styles: a normal street map in light mode, City Help web's dark map in dark mode. */
export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

const PIN_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';

interface Props {
  pins: Pin[];
  me: { lat: number; lng: number } | null;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  labelFor: (pin: Pin) => string;
  meLabel: string;
}

/** The MapLibre map. Loaded lazily so the library stays out of the main bundle. */
export default function MapView({ pins, me, selectedId, onSelect, labelFor, meLabel }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef(new globalThis.Map<number, Marker>());
  const meMarker = useRef<Marker | null>(null);
  const fitted = useRef(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const m = new MapLibreMap({ container: box.current!, style: MAP_STYLES[getTheme()], center: KL_CENTRE, zoom: 11, attributionControl: { compact: true } });
    m.on('click', () => onSelectRef.current(null));
    map.current = m;
    const own = markers.current;
    return () => {
      own.clear();
      meMarker.current = null;
      m.remove();
      map.current = null;
    };
  }, []);

  // Pins: rebuild when the list changes.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    for (const mk of markers.current.values()) mk.remove();
    markers.current.clear();
    for (const p of pins) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `map-pin st-${p.tone}`;
      el.innerHTML = PIN_SVG;
      el.setAttribute('aria-label', labelFor(p));
      el.dataset.testid = 'map-pin';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectRef.current(p.ticket.id);
      });
      markers.current.set(p.ticket.id, new Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m));
    }
    if (!fitted.current && pins.length) {
      fitted.current = true;
      const b = new LngLatBounds();
      for (const p of pins) b.extend([p.lng, p.lat]);
      m.fitBounds(b, { padding: 64, maxZoom: 15, duration: 0 });
    }
  }, [pins, labelFor]);

  useEffect(() => {
    for (const [id, mk] of markers.current) mk.getElement().classList.toggle('map-pin-on', id === selectedId);
  }, [selectedId, pins]);

  useEffect(() => {
    const m = map.current;
    if (!m || !me) return;
    if (!meMarker.current) {
      const el = document.createElement('span');
      el.className = 'map-me';
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', meLabel);
      meMarker.current = new Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(m);
      if (!fitted.current) m.jumpTo({ center: [me.lng, me.lat], zoom: 14 });
    } else {
      meMarker.current.setLngLat([me.lng, me.lat]);
    }
  }, [me, meLabel]);

  // Inline: maplibre-gl.css sets .maplibregl-map { position: relative }, which beats a Tailwind class.
  return <div ref={box} style={{ position: 'absolute', inset: 0 }} data-testid="map-canvas" />;
}
