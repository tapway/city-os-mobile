import { useEffect, useRef } from 'react';
import { type GeoJSONSource, LngLatBounds, Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { GROUP_PROPERTIES, groupRing, KL_CENTRE, pinsGeoJSON, type Pin, type ToneCounts } from '../lib/map-pins';
import { getTheme } from '../lib/theme';

// MapLibre 6 looks for its worker next to its own file, which the bundler renames: point it at the copy Vite emits.
setWorkerUrl(workerUrl);

/** Keyless OpenFreeMap styles: a normal street map in light mode, City Help web's dark map in dark mode. */
export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

const PIN_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';

const SOURCE = 'tickets';
/** Groups never break up below this zoom, so tickets at the same spot stay one tappable group. */
const MAX_ZOOM = 18;

interface Props {
  pins: Pin[];
  me: { lat: number; lng: number } | null;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  /** Tickets that share one spot and never split: the page lists them. */
  onGroup: (ids: number[]) => void;
  labelFor: (pin: Pin) => string;
  groupLabelFor: (counts: ToneCounts, total: number) => string;
  meLabel: string;
}

/** MapLibre opens its compact credit box on load; fold it to the small "i" until tapped. */
function foldCredits(m: MapLibreMap) {
  const a = m.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact');
  a?.classList.remove('maplibregl-compact-show');
  a?.removeAttribute('open');
}

/** The MapLibre map. Loaded lazily so the library stays out of the main bundle. */
export default function MapView({ pins, me, selectedId, onSelect, onGroup, labelFor, groupLabelFor, meLabel }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const shown = useRef(new globalThis.Map<string, Marker>());
  const meMarker = useRef<Marker | null>(null);
  const fitted = useRef(false);
  const ready = useRef(false);
  const latest = useRef({ pins, selectedId, onSelect, onGroup, labelFor, groupLabelFor });
  latest.current = { pins, selectedId, onSelect, onGroup, labelFor, groupLabelFor };

  /** Frames every ticket once, after the map has loaded and knows its size; room at the top for the legend. */
  const fitOnce = useRef(() => {});
  fitOnce.current = () => {
    const m = map.current;
    const all = latest.current.pins;
    if (!m || !ready.current || fitted.current || !all.length) return;
    fitted.current = true;
    m.resize();
    const b = new LngLatBounds();
    for (const p of all) b.extend([p.lng, p.lat]);
    m.fitBounds(b, { padding: { top: 72, bottom: 40, left: 40, right: 40 }, maxZoom: 15, duration: 0 });
  };

  const clearMarkers = () => {
    for (const mk of shown.current.values()) mk.remove();
    shown.current.clear();
  };

  /** Draws a button for every group and single ticket MapLibre shows at this zoom. */
  const sync = useRef(() => {});
  sync.current = () => {
    const m = map.current;
    if (!m || !ready.current || !m.isSourceLoaded(SOURCE)) return;
    const { pins: all, selectedId: sel } = latest.current;
    const byId = new globalThis.Map(all.map((p) => [p.ticket.id, p]));
    const seen = new Set<string>();
    for (const f of m.querySourceFeatures(SOURCE)) {
      const props = f.properties as Record<string, number>;
      const at = (f.geometry as { coordinates: [number, number] }).coordinates;
      const key = props.cluster ? `g${props.cluster_id}-${props.point_count}` : `p${props.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let mk = shown.current.get(key);
      if (!mk) {
        const el = props.cluster ? groupButton(m, props, at) : pinButton(byId.get(props.id!));
        if (!el) continue;
        mk = new Marker({ element: el }).setLngLat(at).addTo(m);
        shown.current.set(key, mk);
      }
      if (!props.cluster) mk.getElement().classList.toggle('map-pin-on', props.id === sel);
    }
    for (const [k, mk] of shown.current) {
      if (!seen.has(k)) {
        mk.remove();
        shown.current.delete(k);
      }
    }
  };

  const pinButton = (p: Pin | undefined) => {
    if (!p) return null;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `map-dot dot-${p.tone}`;
    el.innerHTML = PIN_SVG;
    el.setAttribute('aria-label', latest.current.labelFor(p));
    el.dataset.testid = 'map-pin';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      latest.current.onSelect(p.ticket.id);
    });
    return el;
  };

  const groupButton = (m: MapLibreMap, props: Record<string, number>, at: [number, number]) => {
    const counts: ToneCounts = { bad: props.bad ?? 0, progress: props.progress ?? 0, new: props.new ?? 0, done: props.done ?? 0 };
    const total = props.point_count!;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `map-group ${total >= 100 ? 'map-group-l' : total >= 10 ? 'map-group-m' : ''}`;
    el.style.background = groupRing(counts);
    const n = document.createElement('span');
    n.className = 'num';
    n.textContent = String(total);
    el.append(n);
    el.setAttribute('aria-label', latest.current.groupLabelFor(counts, total));
    el.dataset.testid = 'map-group';
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const src = m.getSource(SOURCE) as GeoJSONSource;
      const zoom = await src.getClusterExpansionZoom(props.cluster_id!);
      if (zoom <= MAX_ZOOM && m.getZoom() < MAX_ZOOM) {
        m.easeTo({ center: at, zoom });
        return;
      }
      const leaves = await src.getClusterLeaves(props.cluster_id!, total, 0);
      latest.current.onGroup(leaves.map((l) => l.properties!.id as number));
    });
    return el;
  };

  useEffect(() => {
    const m = new MapLibreMap({ container: box.current!, style: MAP_STYLES[getTheme()], center: KL_CENTRE, zoom: 11, maxZoom: MAX_ZOOM, attributionControl: { compact: true } });
    m.on('click', () => latest.current.onSelect(null));
    m.on('load', () => {
      foldCredits(m);
      m.addSource(SOURCE, {
        type: 'geojson',
        data: pinsGeoJSON(latest.current.pins),
        cluster: true,
        clusterRadius: 60,
        clusterMaxZoom: MAX_ZOOM,
        clusterProperties: GROUP_PROPERTIES,
      });
      // Invisible: MapLibre only builds the source's tiles while a layer uses it.
      m.addLayer({ id: SOURCE, type: 'circle', source: SOURCE, paint: { 'circle-radius': 0, 'circle-opacity': 0 } });
      ready.current = true;
      fitOnce.current();
    });
    m.once('idle', () => foldCredits(m));
    m.on('render', () => sync.current());
    map.current = m;
    return () => {
      clearMarkers();
      meMarker.current = null;
      ready.current = false;
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (ready.current) {
      clearMarkers();
      (m.getSource(SOURCE) as GeoJSONSource).setData(pinsGeoJSON(pins));
    }
    fitOnce.current();
  }, [pins, labelFor, groupLabelFor]);

  useEffect(() => {
    sync.current();
  }, [selectedId]);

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
