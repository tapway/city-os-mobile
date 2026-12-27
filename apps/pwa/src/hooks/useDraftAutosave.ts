import { useEffect, useRef } from 'react';
import { saveDraft, type ReportDraft } from '../lib/report-draft';

/**
 * Keeps the officer's unsent report on the phone: 400 ms after the last change,
 * and at once when the page closes (a tab, Cancel), so the last keystrokes are kept.
 *
 * `on` is false until the stored draft is loaded, so the empty form can't overwrite it.
 * Call the returned `stop` once the report is sent: saving then stays off for good,
 * so closing the page can't bring the sent report back as a draft.
 */
export function useDraftAutosave(user: string | null, on: boolean, draft: ReportDraft, changes: readonly unknown[]): () => void {
  const latest = useRef(draft);
  latest.current = draft;
  // The unmount save runs with the first render's values, so it reads the user from here.
  const userRef = useRef(user);
  userRef.current = user;
  const stopped = useRef(false);
  const saving = useRef(false);
  saving.current = !!user && on && !stopped.current;

  useEffect(() => {
    if (!saving.current) return;
    const id = setTimeout(() => void saveDraft(user!, latest.current).catch(() => undefined), 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ...changes]);

  useEffect(
    () => () => {
      if (saving.current) void saveDraft(userRef.current!, latest.current).catch(() => undefined);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return () => {
    stopped.current = true;
    saving.current = false;
  };
}
