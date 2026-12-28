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

// The Camera part is left out when City Help has no name for the camera (#53).
const AI_LINE = /^\s*Source:\s*\S+\s+(?:Camera:\s*.*?\s+)?Detection:\s*(.+?)\s+Time:\s*(\S+)\s*$/i;

/** What the AI saw and when, from the Nexus description line; null for any other description. */
export function aiDetection(description: string | null | undefined): { what: string; at: string } | null {
  const m = description ? AI_LINE.exec(description) : null;
  return m ? { what: m[1]!, at: m[2]! } : null;
}
