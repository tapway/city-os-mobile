import { useEffect, useRef, useState, type RefObject } from 'react';
import { pullDistance, shouldRefresh } from '../lib/pull-to-refresh';

/** Pull the scrolling element down from its top to reload what is on screen; off while `enabled` is false. */
export function usePullToRefresh(ref: RefObject<HTMLElement | null>, onRefresh: () => Promise<unknown>, enabled = true) {
  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);
  const latest = useRef(onRefresh);
  latest.current = onRefresh;
  const on = useRef(enabled);
  on.current = enabled;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let startY: number | null = null;
    let last = 0;

    const onStart = (e: TouchEvent) => {
      startY = !on.current || busy.current || e.touches.length !== 1 ? null : e.touches[0]!.clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (startY === null) return;
      last = pullDistance(startY, e.touches[0]!.clientY, el.scrollTop);
      setDistance(last);
    };
    const onEnd = async () => {
      if (startY === null) return;
      startY = null;
      const go = shouldRefresh(last);
      last = 0;
      setDistance(0);
      if (!go) return;
      busy.current = true;
      setRefreshing(true);
      try {
        await latest.current();
      } finally {
        busy.current = false;
        setRefreshing(false);
      }
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: true });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [ref]);

  return { distance, refreshing };
}
