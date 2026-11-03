import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const IDLE_MS = 2800;

/**
 * Whether the reader's bars are showing. They fade after a moment without the
 * pointer moving and stay while `hold` is set, as when a panel is open. In focus
 * mode only the window's edges bring them back.
 */
export function useChromeFade(hold: boolean) {
  const [shown, setShown] = useState(true);
  const [focus, setFocus] = useState(false);
  const focusNow = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const arm = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setShown(false);
    }, IDLE_MS);
  }, []);

  useEffect(() => {
    arm();
    return () => {
      clearTimeout(timer.current);
    };
  }, [arm]);

  /** The pointer moved: `edge` says it is near the top or bottom of the window. */
  const poke = useCallback(
    (edge: boolean) => {
      if (focusNow.current && !edge) return;
      setShown(true);
      arm();
    },
    [arm],
  );

  const toggle = useCallback(() => {
    setShown((value) => {
      if (!value) arm();
      else clearTimeout(timer.current);
      return !value;
    });
  }, [arm]);

  const toggleFocus = useCallback(() => {
    focusNow.current = !focusNow.current;
    setFocus(focusNow.current);
    setShown(!focusNow.current);
    if (!focusNow.current) arm();
  }, [arm]);

  return { shown: shown || hold, focus, poke, toggle, toggleFocus };
}

/**
 * Keys reach a reader through its root element, so it takes the focus whenever
 * nothing else has it: when a book opens from a cover that's now out of reach,
 * or when the button that was clicked has just gone away.
 */
export function useKeepFocus(root: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (active && document.activeElement === document.body) root.current?.focus({ preventScroll: true });
  });
}
