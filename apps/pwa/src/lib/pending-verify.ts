/**
 * Holds an Operator's verify swipe for a few seconds before sending it, so
 * Undo needs no call to City Help. Leaving the screen sends what is held.
 */
export type VerifyAction = 'confirm' | 'void';

export interface PendingVerifyOptions {
  send: (uid: string, action: VerifyAction) => Promise<unknown>;
  delayMs?: number;
  onDone: (uid: string, action: VerifyAction) => void;
  onError: (uid: string, action: VerifyAction, error: unknown) => void;
}

export function createPendingVerify({ send, delayMs = 5000, onDone, onError }: PendingVerifyOptions) {
  const held = new Map<string, { action: VerifyAction; timer: ReturnType<typeof setTimeout> }>();

  const fire = (uid: string) => {
    const entry = held.get(uid);
    if (!entry) return;
    clearTimeout(entry.timer);
    held.delete(uid);
    send(uid, entry.action).then(
      () => onDone(uid, entry.action),
      (error: unknown) => onError(uid, entry.action, error),
    );
  };

  return {
    add(uid: string, action: VerifyAction) {
      if (held.has(uid)) return;
      held.set(uid, { action, timer: setTimeout(() => fire(uid), delayMs) });
    },
    undo(uid: string) {
      const entry = held.get(uid);
      if (!entry) return;
      clearTimeout(entry.timer);
      held.delete(uid);
    },
    flush() {
      for (const uid of held.keys()) fire(uid);
    },
    pending: () => [...held.keys()],
  };
}
