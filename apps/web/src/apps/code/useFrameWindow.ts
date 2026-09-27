/**
 * Makes a workbench iframe behave like the rest of its Nimbus window: a click
 * inside focuses the window, system shortcuts still work while it has the
 * keyboard, and its page title becomes the window's.
 */
import { useEffect, type RefObject } from 'react';

import type { WindowHandle } from '@/shell/window/WindowContext';
import { useWindowsStore } from '@/stores/windows';

/** Keys that may be a system shortcut; plain typing never is. */
function mayBeShortcut(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.altKey || event.metaKey || /^F\d+$/.test(event.code);
}

export function useFrameWindow(
  frameRef: RefObject<HTMLIFrameElement | null>,
  window: WindowHandle,
  fallbackTitle: string,
): void {
  const { id, setTitle } = window;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let unwire: (() => void) | undefined;

    // Each load is a new document (opening a folder reloads the page).
    const wire = () => {
      unwire?.();
      const inner = frame.contentWindow;
      const doc = frame.contentDocument;
      if (!inner || !doc) return;

      const onPointerDown = () => useWindowsStore.getState().focus(id);
      // Replayed on the desktop, whose shortcut listener takes what it knows.
      const onKeyDown = (event: KeyboardEvent) => {
        if (!mayBeShortcut(event)) return;
        const replay = new KeyboardEvent('keydown', {
          key: event.key,
          code: event.code,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
          metaKey: event.metaKey,
          repeat: event.repeat,
          cancelable: true,
        });
        globalThis.dispatchEvent(replay);
        if (!replay.defaultPrevented) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      const showTitle = () => setTitle(doc.title.trim() || fallbackTitle);
      const titles = new MutationObserver(showTitle);
      titles.observe(doc.head, { subtree: true, childList: true, characterData: true });
      showTitle();

      inner.addEventListener('pointerdown', onPointerDown, true);
      inner.addEventListener('keydown', onKeyDown, true);
      unwire = () => {
        titles.disconnect();
        inner.removeEventListener('pointerdown', onPointerDown, true);
        inner.removeEventListener('keydown', onKeyDown, true);
      };
    };

    frame.addEventListener('load', wire);
    return () => {
      frame.removeEventListener('load', wire);
      unwire?.();
    };
  }, [frameRef, id, setTitle, fallbackTitle]);

  // The keyboard follows the window: focusing it by its title bar or the
  // dock puts the cursor back in the editor.
  useEffect(() => {
    if (window.focused) frameRef.current?.contentWindow?.focus();
  }, [window.focused, frameRef]);
}
