/**
 * Ticket text written by machines, made readable. AI/CCTV tickets from the
 * Nexus feed arrive with a raw camera id (a long hex string) in the location
 * and a machine line as the description:
 *   "Source: kl_nexus Camera: e1680… Detection: flood Time: 2026-12-22T11:35:17.5+00:00"
 */

/** 20 or more hex characters: a machine id nobody can read. */
const LONG_ID = /\b[0-9a-f]{20,}\b/gi;

/** The location without raw camera ids; null when nothing readable is left. */
export function placeLabel(desc: string | null | undefined): string | null {
  if (!desc) return null;
  const cleaned = desc
    .replace(LONG_ID, '')
    .replace(/^\s*camera:\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || null;
}

export interface Place {
  camera: string | null;
  road: string | null;
  /** The road is that of the closest named camera, not the ticket's own. */
  near: boolean;
}

/** "C026 · Jalan Gombak", or "ROL44 · Near Jalan Raja"; null when nothing is known. */
export function placeTitle(place: Place | null | undefined, nearText: (road: string) => string): string | null {
  if (!place) return null;
  const road = place.road && (place.near ? nearText(place.road) : place.road);
  return [place.camera, road].filter(Boolean).join(' · ') || null;
}

/** City Help's own location text, with the camera's code in front when the text does not have it. */
export function helpPlace(ticket: { location_desc: string | null; camera_name?: string | null }): string | null {
  const label = placeLabel(ticket.location_desc);
  const code = ticket.camera_name;
  return label && code && !label.includes(code) ? `${code} · ${label}` : label;
}

const AI_LINE = /^\s*Source:\s*\S+\s+Camera:\s*.*?\s+Detection:\s*(.+?)\s+Time:\s*(\S+)\s*$/i;

/** What the AI saw and when, from the Nexus description line; null for any other description. */
export function aiDetection(description: string | null | undefined): { what: string; at: string } | null {
  const m = description ? AI_LINE.exec(description) : null;
  return m ? { what: m[1]!, at: m[2]! } : null;
}
