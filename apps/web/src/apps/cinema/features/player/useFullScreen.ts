import { useCallback, useEffect, useState, type RefObject } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { useWindowsStore } from '@/stores/windows';

interface FullScreen {
  /** The browser itself is filling the display with the player. */
  browser: boolean;
  /** Either way of filling the screen, for the button and the F key. */
  active: boolean;
  toggle: () => void;
  leave: () => void;
}

/**
 * Asks the browser for real full screen. A browser can say no, inside a locked-down frame for
 * one, so the window then fills the desktop rather than the button doing nothing.
 */
export function useFullScreen(
  root: RefObject<HTMLElement | null>,
  say: (text: string) => void,
): FullScreen {
  const { id } = useWindow();
  const [browser, setBrowser] = useState(false);
  const [fellBack, setFellBack] = useState(false);
  const windowFull = useWindowsStore((store) => store.windows[id]?.mode === 'fullscreen');
  // The window's own green button can undo the fallback, so its mode has the last word.
  const filled = fellBack && windowFull;

  useEffect(() => {
    const onChange = () => setBrowser(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [root]);

  const fill = useCallback(() => {
    const windows = useWindowsStore.getState();
    if (windows.windows[id]?.mode !== 'fullscreen') windows.toggleFullscreen(id);
    setFellBack(true);
    say('This browser kept its full screen closed, so the window fills the desktop');
  }, [id, say]);

  const unfill = useCallback(() => {
    setFellBack(false);
    const windows = useWindowsStore.getState();
    if (windows.windows[id]?.mode === 'fullscreen') windows.toggleFullscreen(id);
  }, [id]);

  const leave = useCallback(() => {
    if (document.fullscreenElement === root.current) void document.exitFullscreen();
    if (filled) unfill();
  }, [root, filled, unfill]);

  const toggle = useCallback(() => {
    if (document.fullscreenElement === root.current) {
      void document.exitFullscreen();
    } else if (filled) {
      unfill();
    } else if (!document.fullscreenEnabled || !root.current) {
      fill();
    } else {
      root.current.requestFullscreen().catch(fill);
    }
  }, [root, filled, unfill, fill]);

  return { browser, active: browser || filled, toggle, leave };
}
