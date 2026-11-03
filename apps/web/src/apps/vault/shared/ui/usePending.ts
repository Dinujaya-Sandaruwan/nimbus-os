import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs one piece of async work at a time for a control: repeat clicks while
 * it's running do nothing, and `pending` says when to show that it's busy.
 */
export function usePending(): {
  pending: boolean;
  run: (work: () => unknown) => void;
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

  const run = useCallback((work: () => unknown) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    void Promise.resolve()
      .then(work)
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
        if (mounted.current) setPending(false);
      });
  }, []);

  return { pending, run };
}
