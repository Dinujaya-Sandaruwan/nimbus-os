import { useEffect } from 'react';

import { useLatest } from '@/hooks/useLatest';

export interface ShortcutActions {
  switcher: () => void;
  commands: () => void;
  toggleMode: () => void;
  save: () => void;
  search: () => void;
  back: () => void;
  forward: () => void;
  newNote: () => void;
  closeTab: () => void;
  newTab: () => void;
  nextTab: () => void;
  previousTab: () => void;
  graph: () => void;
  today: () => void;
}

/** Which action a key press means, if any. */
export function shortcutFor(
  event: Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'code'>,
): keyof ShortcutActions | null {
  const mod = event.metaKey || event.ctrlKey;
  if (mod && !event.altKey) {
    if (event.shiftKey) return event.code === 'KeyF' ? 'search' : null;
    switch (event.code) {
      case 'KeyO':
        return 'switcher';
      case 'KeyE':
        return 'toggleMode';
      case 'KeyS':
        return 'save';
      case 'BracketLeft':
        return 'back';
      case 'BracketRight':
        return 'forward';
      default:
        return null;
    }
  }
  if (event.altKey && !event.shiftKey && !mod) return event.code === 'KeyP' ? 'commands' : null;
  // The browser keeps Cmd+N, Cmd+W and Ctrl+Tab for itself, so these use Option+Shift.
  if (event.altKey && event.shiftKey && !mod) {
    switch (event.code) {
      case 'KeyN':
        return 'newNote';
      case 'KeyW':
        return 'closeTab';
      case 'KeyG':
        return 'graph';
      case 'KeyT':
        return 'newTab';
      case 'KeyD':
        return 'today';
      case 'BracketLeft':
        return 'previousTab';
      case 'BracketRight':
        return 'nextTab';
      default:
        return null;
    }
  }
  return null;
}

/**
 * Listens on the page, not the app's own element, since a click on the canvas
 * or a blank area leaves focus outside it. Only the frontmost window takes keys.
 */
export function useShortcuts(focused: boolean, actions: ShortcutActions): void {
  const latest = useLatest(actions);
  useEffect(() => {
    if (!focused) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const action = shortcutFor(event);
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      latest.current[action]();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [focused, latest]);
}
