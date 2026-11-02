import { useCallback, useEffect, useRef, useState } from 'react';

/** How long work may take before a spinner shows, so quick work doesn't flash one. */
export const SPINNER_DELAY = 150;

/**
 * Runs File's slower commands one at a time: `busy` while one runs, so a
 * second click is ignored, and `spinning` once it has run for a moment.
 */
export function usePending(): {
  busy: boolean;
  spinning: boolean;
  run: (work: () => Promise<unknown>) => void;
} {
  const [busy, setBusy] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const running = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const run = useCallback((work: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const timer = setTimeout(() => {
      if (live.current) setSpinning(true);
    }, SPINNER_DELAY);
    void work().finally(() => {
      clearTimeout(timer);
      running.current = false;
      if (!live.current) return;
      setBusy(false);
      setSpinning(false);
    });
  }, []);
  return { busy, spinning, run };
}
