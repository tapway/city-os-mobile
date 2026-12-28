import type { DedupMatch, DedupResult } from './help-api';

/** How close an existing report must be to warn about it. */
export const NEARBY_M = 50;

/** The closest existing ticket within 50 m, or null. Matches without a distance are ignored. */
export function nearbyDuplicate(result: DedupResult | undefined): DedupMatch | null {
  const close = (result?.matches ?? []).filter((x) => Number.isFinite(x.distance_m) && x.distance_m <= NEARBY_M);
  return close.sort((a, b) => a.distance_m - b.distance_m)[0] ?? null;
}

/** What to check, or null until both a type and a location are chosen. */
export function dedupKey(code: string, lat: number | null, lng: number | null) {
  return code && lat !== null && lng !== null ? { code, lat, lng } : null;
}
