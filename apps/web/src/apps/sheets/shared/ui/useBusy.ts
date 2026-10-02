import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Work started by a click that the user waits for: `run` marks it busy,
 * lets the browser paint, does the work and clears the mark, ignoring
 * clicks while it runs.
 */
export function useBusy(): [busy: boolean, run: (work: () => unknown) => void] {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = useCallback((work: () => unknown) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setTimeout(() => {
      void (async () => {
        try {
          await work();
        } finally {
          running.current = false;
          if (mounted.current) setBusy(false);
        }
      })();
    }, 0);
  }, []);
  return [busy, run];
}
