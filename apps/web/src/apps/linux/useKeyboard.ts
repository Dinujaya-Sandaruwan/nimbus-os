import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { machine } from '@/system/vm/machine';

import { ClipboardBridge, isCopyShortcut, isPasteShortcut } from './clipboard';
import { scancodes, syncModifiers } from './keymap';

/**
 * Keyboard and clipboard for an element standing in for a Linux window.
 * X sends the keys to the window with its focus (see system/linux/sync).
 */
export function useKeyboard(focused: boolean, host: React.RefObject<HTMLElement | null>) {
  const pressed = useRef(new Set<string>());
  const [clipboard] = useState(() => new ClipboardBridge((codes) => machine.sendKeys(codes)));
  useEffect(() => () => clipboard.dispose(), [clipboard]);

  // Keys held while focus leaves would otherwise repeat in the guest forever.
  const releaseKeys = useCallback(() => {
    const codes = [...pressed.current].flatMap((code) => scancodes(code, false) ?? []);
    pressed.current.clear();
    if (codes.length) clipboard.keys(codes);
  }, [clipboard]);

  useEffect(() => {
    if (focused) host.current?.focus({ preventScroll: true });
    else releaseKeys();
  }, [focused, host, releaseKeys]);

  return {
    clipboard,
    handlers: {
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.defaultPrevented) return;
        const codes = scancodes(event.code, true);
        if (!codes) return;
        // The paste shortcut goes on to the browser, which answers it with
        // a paste event (below).
        if (isPasteShortcut(event)) clipboard.holdForPaste();
        else event.preventDefault();
        const modifiers = syncModifiers(pressed.current, event, event.code);
        pressed.current.add(event.code);
        clipboard.keys([...modifiers, ...codes]);
        if (isCopyShortcut(event)) clipboard.copySoon();
      },
      onKeyUp: (event: KeyboardEvent<HTMLElement>) => {
        const codes = scancodes(event.code, false);
        if (!codes) return;
        event.preventDefault();
        const modifiers = syncModifiers(pressed.current, event, event.code);
        pressed.current.delete(event.code);
        clipboard.keys([...modifiers, ...codes]);
        // Browsers on macOS send no keyup for keys released while Command
        // is held, so release everything with it.
        if (event.key === 'Meta') releaseKeys();
      },
      onBlur: releaseKeys,
      onPaste: (event: React.ClipboardEvent<HTMLElement>) => {
        event.preventDefault();
        void clipboard.paste(event.clipboardData.getData('text/plain'));
      },
    },
  };
}
