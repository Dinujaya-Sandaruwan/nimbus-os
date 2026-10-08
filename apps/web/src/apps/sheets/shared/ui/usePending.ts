import { useEffect, useRef, useState } from 'react';

/** How long work runs before its spinner shows, so quick work never flashes one. */
export const SPINNER_DELAY = 150;

/**
 * Runs an action that may take a while: while its promise is unsettled,
 * repeat calls are ignored, and after `SPINNER_DELAY` ms `spinning` turns
 * on so the control that started it can show a spinner.
 */
export function usePending(action: () => unknown): {
  run: () => void;
  pending: boolean;
  spinning: boolean;
} {
  const [pending, setPending] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const busy = useRef(false);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const run = () => {
    if (busy.current) return;
    const result = action();
    if (!(result instanceof Promise)) return;
    busy.current = true;
    setPending(true);
    const timer = setTimeout(() => {
      if (live.current) setSpinning(true);
    }, SPINNER_DELAY);
    void result
      .catch((error: unknown) => console.error(error))
      .finally(() => {
        clearTimeout(timer);
        busy.current = false;
        if (!live.current) return;
        setPending(false);
        setSpinning(false);
      });
  };

  return { run, pending, spinning };
}
