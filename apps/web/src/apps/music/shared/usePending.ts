/** Shows waiting indicators only once a wait has gone on long enough to notice. */
import { useEffect, useState } from 'react';

export const PENDING_DELAY = 130;

/** `active`, but only after it has stayed true for `delay` ms. */
export function useDelayed(active: boolean, delay = PENDING_DELAY): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setShown(true), delay);
    return () => {
      clearTimeout(timer);
      setShown(false);
    };
  }, [active, delay]);
  return active && shown;
}

/** Runs one async job at a time, with a state to show while it runs. */
export function usePendingAction() {
  const [pending, setPending] = useState(false);
  const showing = useDelayed(pending);
  const run = (job: () => Promise<unknown>) => {
    if (pending) return;
    setPending(true);
    void job().finally(() => setPending(false));
  };
  return { pending, showing, run };
}
