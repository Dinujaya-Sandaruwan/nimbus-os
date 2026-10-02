import { useCallback, useEffect, useRef, useState } from 'react';

/** How long work may run before it shows a spinner, so quick work doesn't flash one. */
export const PENDING_DELAY = 150;

/**
 * Runs the work a click starts, one at a time: clicks while it runs are
 * ignored, and `showing` turns on once it has run for `PENDING_DELAY` ms.
 * Work that returns a promise is pending until it settles; `then` hears
 * what it gave.
 */
export function usePending(): {
  busy: boolean;
  showing: boolean;
  run: <T>(work: () => T | Promise<T>, then?: (value: T) => void) => void;
} {
  const [busy, setBusy] = useState(false);
  const [showing, setShowing] = useState(false);
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(<T>(work: () => T | Promise<T>, then?: (value: T) => void) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const timer = setTimeout(() => {
      if (mounted.current) setShowing(true);
    }, PENDING_DELAY);
    const finish = () => {
      clearTimeout(timer);
      running.current = false;
      if (!mounted.current) return;
      setBusy(false);
      setShowing(false);
    };
    let result: T | Promise<T>;
    try {
      result = work();
    } catch (error) {
      finish();
      throw error;
    }
    if (!(result instanceof Promise)) {
      finish();
      then?.(result);
      return;
    }
    result.then(
      (value) => {
        finish();
        if (mounted.current) then?.(value);
      },
      (error: unknown) => {
        finish();
        console.error(error);
      },
    );
  }, []);

  return { busy, showing, run };
}
