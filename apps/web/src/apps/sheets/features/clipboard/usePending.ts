import { useCallback, useEffect, useRef, useState } from 'react';

/** How long work may take before its button shows a spinner, so quick work doesn't flash one. */
const SPINNER_DELAY = 150;

/**
 * Runs async work from a click: repeat clicks are ignored until it ends,
 * and `pending` turns on once it has taken longer than a moment.
 */
export function usePending(): [boolean, (work: () => Promise<unknown>) => void] {
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const run = useCallback((work: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    timer.current = setTimeout(() => setPending(true), SPINNER_DELAY);
    void work().finally(() => {
      running.current = false;
      clearTimeout(timer.current);
      setPending(false);
    });
  }, []);
  return [pending, run];
}
