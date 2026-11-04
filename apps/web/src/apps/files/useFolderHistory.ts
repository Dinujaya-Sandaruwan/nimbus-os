import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** A folder a window has been to, and how far down it was when the window left it. */
export interface Place {
  path: string;
  scrollTop: number;
}

export interface FolderHistory {
  stack: Place[];
  index: number;
}

export const historyAt = (path: string): FolderHistory => ({
  stack: [{ path, scrollTop: 0 }],
  index: 0,
});

/** The history with the place being left marked with how far down it was. */
function leaving(history: FolderHistory, scrollTop: number): Place[] {
  return history.stack.map((place, index) =>
    index === history.index ? { ...place, scrollTop } : place,
  );
}

/** Goes somewhere new, which starts at the top and drops anything that was ahead. */
export function visit(history: FolderHistory, path: string, scrollTop: number): FolderHistory {
  if (history.stack[history.index]?.path === path) return history;
  const stack = [
    ...leaving(history, scrollTop).slice(0, history.index + 1),
    { path, scrollTop: 0 },
  ];
  return { stack, index: stack.length - 1 };
}

/** Goes back or forward to a place, which remembers how far down it was. */
export function step(history: FolderHistory, delta: number, scrollTop: number): FolderHistory {
  const index = Math.min(history.stack.length - 1, Math.max(0, history.index + delta));
  if (index === history.index) return history;
  return { stack: leaving(history, scrollTop), index };
}

/** Where a Files window has been. `content` is the pane whose scrolling each place remembers. */
export function useFolderHistory(start: string, content: RefObject<HTMLElement | null>) {
  const [history, setHistory] = useState(() => historyAt(start));
  const place = history.stack[history.index];

  const go = useCallback(
    (path: string) => {
      const scrollTop = content.current?.scrollTop ?? 0;
      setHistory((current) => visit(current, path, scrollTop));
    },
    [content],
  );
  const stepBy = useCallback(
    (delta: number) => {
      const scrollTop = content.current?.scrollTop ?? 0;
      setHistory((current) => step(current, delta, scrollTop));
    },
    [content],
  );

  return {
    place,
    go,
    stepBy,
    canGoBack: history.index > 0,
    canGoForward: history.index < history.stack.length - 1,
  };
}

/**
 * Puts `content` where `place` remembers being, once `ready` says its listing is drawn: a new
 * folder at the top, and one gone back to where it was left.
 */
export function useRestoreScroll(
  content: RefObject<HTMLElement | null>,
  place: Place | undefined,
  ready: boolean,
) {
  const restored = useRef<Place | undefined>(undefined);
  useLayoutEffect(() => {
    const pane = content.current;
    if (!pane || !place || !ready || restored.current === place) return;
    restored.current = place;
    pane.scrollTo(0, place.scrollTop);
  }, [content, place, ready]);
}
