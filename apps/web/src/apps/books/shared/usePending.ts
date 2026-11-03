import { useCallback, useEffect, useRef, useState } from 'react';

/** How long work runs before its spinner appears, so quick work doesn't flash. */
export const PENDING_DELAY = 130;

/** True once `active` has lasted past the delay, false as soon as it ends. */
export function useDelayed(active: boolean, delay = PENDING_DELAY): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      setShown(true);
    }, delay);
    return () => {
      clearTimeout(timer);
      setShown(false);
    };
  }, [active, delay]);
  return shown && active;
}

/**
 * Wraps async work started by a click: repeat clicks are ignored until it
 * ends, and `showing` turns on after the delay for the control's spinner.
 */
export function usePendingAction(): {
  pending: boolean;
  showing: boolean;
  run: (work: () => Promise<unknown>) => void;
} {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = useCallback((work: () => Promise<unknown>) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    void work()
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
        if (mounted.current) setPending(false);
      });
  }, []);
  return { pending, showing: useDelayed(pending), run };
}
