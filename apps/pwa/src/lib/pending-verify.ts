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
  /** Called with the number still held, after every add, undo and send. */
  onChange?: (held: number) => void;
}

/** How long a verify swipe waits for Undo before it is sent. */
export const VERIFY_HOLD_MS = 5000;

export function createPendingVerify({ send, delayMs = VERIFY_HOLD_MS, onDone, onError, onChange }: PendingVerifyOptions) {
  const held = new Map<string, { action: VerifyAction; timer: ReturnType<typeof setTimeout> }>();

  /** Drops a held item without sending it; false once it has been sent. */
  const drop = (uid: string): boolean => {
    const entry = held.get(uid);
    if (!entry) return false;
    clearTimeout(entry.timer);
    held.delete(uid);
    return true;
  };

  const fire = (uid: string) => {
    const action = held.get(uid)?.action;
    if (!action || !drop(uid)) return;
    onChange?.(held.size);
    send(uid, action).then(
      () => onDone(uid, action),
      (error: unknown) => onError(uid, action, error),
    );
  };

  return {
    add(uid: string, action: VerifyAction) {
      if (held.has(uid)) return;
      held.set(uid, { action, timer: setTimeout(() => fire(uid), delayMs) });
      onChange?.(held.size);
    },
    undo(uid: string): boolean {
      const undone = drop(uid);
      if (undone) onChange?.(held.size);
      return undone;
    },
    /** Undoes everything still held and returns those ticket uids. */
    undoAll(): string[] {
      const uids = [...held.keys()];
      for (const uid of uids) drop(uid);
      if (uids.length) onChange?.(0);
      return uids;
    },
    flush() {
      for (const uid of held.keys()) fire(uid);
    },
    pending: () => [...held.keys()],
  };
}
