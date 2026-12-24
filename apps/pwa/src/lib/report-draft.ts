/**
 * The officer's unsent report, kept on the phone so a tab switch, a closed app
 * or a restart does not lose it. One draft per officer; Submit, Discard and
 * sign-out delete it (it can hold a member of the public's phone number, and
 * handsets are shared).
 *
 * Its own database, so the offline queue's schema version is untouched.
 */
import { openDB, type IDBPDatabase } from 'idb';
import type { CameraChoice } from './camera-options';

export interface ReportDraft {
  title: string;
  description: string;
  incidentTypeCode: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  reporterName: string;
  reporterContact: string;
  camera: CameraChoice['camera'] | null;
  /** The photos themselves (Files are Blobs), not their preview URLs. */
  photos: Blob[];
}

const STORE = 'drafts';
let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB(): Promise<IDBPDatabase> {
  dbPromise ??= openDB('city-os-mobile-drafts', 1, {
    upgrade(db) {
      db.createObjectStore(STORE);
    },
  });
  return dbPromise;
}

/** Nothing typed, picked or photographed: the form as it opens. */
export function isEmptyDraft(d: ReportDraft): boolean {
  return (
    ![d.title, d.description, d.incidentTypeCode, d.reporterName, d.reporterContact].some((v) => v.trim()) &&
    d.urgency === 'medium' &&
    !d.camera &&
    d.photos.length === 0
  );
}

export async function loadDraft(user: string): Promise<ReportDraft | null> {
  return ((await (await getDB()).get(STORE, user)) as ReportDraft | undefined) ?? null;
}

/** Saves the draft, or deletes it once the form is back to empty. */
export async function saveDraft(user: string, d: ReportDraft): Promise<void> {
  const db = await getDB();
  await (isEmptyDraft(d) ? db.delete(STORE, user) : db.put(STORE, d, user));
}

export async function clearDraft(user: string): Promise<void> {
  await (await getDB()).delete(STORE, user);
}

export async function clearAllDrafts(): Promise<void> {
  await (await getDB()).clear(STORE);
}
