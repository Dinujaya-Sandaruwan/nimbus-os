import { createContext, useContext, useEffect } from 'react';

import { useLatest } from '@/hooks/useLatest';
import type { CloseGuard } from '@/stores/windows';

/** What an app can do with the window it lives in. */
export interface WindowHandle {
  id: string;
  focused: boolean;
  setTitle: (title: string) => void;
  close: () => void;
  minimize: () => void;
  toggleMaximize: () => void;
  /** Starts moving the window, for apps that draw their own title bar. */
  startDrag: (event: React.PointerEvent<HTMLElement>) => void;
  /** Lets the app veto closing; returns a function that removes the guard. */
  setCloseGuard: (guard: CloseGuard) => () => void;
}

export const WindowContext = createContext<WindowHandle | null>(null);

export function useWindow(): WindowHandle {
  const handle = useContext(WindowContext);
  if (!handle) throw new Error('useWindow() must be used inside an app window');
  return handle;
}

/**
 * Asks before the window closes while `guard` is set, e.g. to save changes.
 * Pass null when there is nothing to protect.
 */
export function useCloseGuard(guard: CloseGuard | null): void {
  const window = useWindow();
  const latest = useLatest(guard);
  const active = guard !== null;
  useEffect(() => {
    if (!active) return;
    return window.setCloseGuard(() => latest.current?.() ?? true);
  }, [active, window, latest]);
}
