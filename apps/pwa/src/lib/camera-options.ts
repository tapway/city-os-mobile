import type { CameraOption } from './help-api';

type Point = { lat: number; lng: number };

export interface CameraChoice {
  camera: CameraOption & Point;
  /** Distance from the GPS fix, or null without one. */
  km: number | null;
  online: boolean;
}

/** Great-circle distance in km. */
export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Cameras that can fill a location, matching the search, nearest first when there is a fix. */
export function cameraChoices(list: CameraOption[], query: string, fix: Point | null): CameraChoice[] {
  const needle = query.trim().toLowerCase();
  const out = list
    .filter((c): c is CameraOption & Point => c.lat !== null && c.lng !== null)
    .filter((c) => !needle || `${c.camera_code} ${c.name} ${c.area_code ?? ''}`.toLowerCase().includes(needle))
    .map((c) => ({ camera: c, km: fix ? distanceKm(fix, c) : null, online: c.online_status?.toLowerCase() === 'online' }));
  return fix ? out.sort((a, b) => a.km! - b.km!) : out;
}
