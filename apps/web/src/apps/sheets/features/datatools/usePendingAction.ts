import { useCallback, useEffect, useRef, useState } from 'react';

/** How long work may take before its spinner shows, so quick work doesn't flash one. */
export const SPINNER_DELAY = 150;

/**
 * Runs `action` once at a time: repeat calls while it is still working
 * are ignored, `pending` is set from the call until the work settles, and
 * `spinning` once it has run longer than SPINNER_DELAY.
 */
export function usePendingAction(action: () => unknown) {
  const [pending, setPending] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    const timer = setTimeout(() => {
      if (mounted.current) setSpinning(true);
    }, SPINNER_DELAY);
    const settle = () => {
      clearTimeout(timer);
      busy.current = false;
      if (!mounted.current) return;
      setPending(false);
      setSpinning(false);
    };
    try {
      void Promise.resolve(action()).finally(settle);
    } catch (error) {
      settle();
      throw error;
    }
  }, [action]);

  return { run, pending, spinning };
}
