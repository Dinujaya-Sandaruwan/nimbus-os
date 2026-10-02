import { useCallback, useEffect, useRef, useState } from 'react';

/** How long work may run before its spinner shows, so quick work doesn't flash one. */
export const PENDING_DELAY = 150;

/**
 * Runs work a click starts, once at a time: while a returned promise is
 * unsettled `pending` is set and further runs are ignored, and `showing`
 * turns on after PENDING_DELAY for the spinner. Synchronous work runs
 * and finishes without either.
 */
export function usePending() {
  const [pending, setPending] = useState(false);
  const [showing, setShowing] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback((work: () => unknown) => {
    if (busy.current) return;
    const result = work();
    if (!(result instanceof Promise)) return;
    busy.current = true;
    setPending(true);
    const timer = setTimeout(() => {
      if (alive.current) setShowing(true);
    }, PENDING_DELAY);
    void result
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timer);
        busy.current = false;
        if (!alive.current) return;
        setPending(false);
        setShowing(false);
      });
  }, []);

  return { pending, showing, run };
}
