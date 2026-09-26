import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { DisplayInput, DisplayState } from '@/system/vm/worker/types';
import { machine } from '@/system/vm/machine';

import { ClipboardBridge, isCopyShortcut, isPasteShortcut } from './clipboard';
import { scancodes, syncModifiers } from './keymap';
import styles from './Display.module.css';

/** Wheel distance, in pixels, of one wheel step in the guest. */
const WHEEL_STEP = 100;
const LINE_HEIGHT = 33;

interface ScreenProps {
  display: DisplayState | null;
  /** The window is focused; keys held down are released when it is not. */
  focused: boolean;
  onHostResize: (width: number, height: number) => void;
}

function buttonsOf(event: PointerEvent): DisplayInput['buttons'] {
  return [(event.buttons & 1) !== 0, (event.buttons & 4) !== 0, (event.buttons & 2) !== 0];
}

/**
 * The emulated screen, drawn by the emulator worker into a canvas it owns
 * (OffscreenCanvas), and the keyboard, mouse and clipboard that go with it.
 * The guest screen is shown at one guest pixel per CSS pixel and the host's
 * cursor stands in for the guest's, so the desktop feels part of the page.
 */
export function Screen({ display, focused, onHostResize }: ScreenProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayRef = useRef(display);
  const resizeRef = useRef(onHostResize);
  // Event handlers and observers read the latest props through these.
  useLayoutEffect(() => {
    displayRef.current = display;
    resizeRef.current = onHostResize;
  });
  const pressed = useRef(new Set<string>());
  const [clipboard] = useState(() => new ClipboardBridge((codes) => machine.sendKeys(codes)));
  useEffect(() => () => clipboard.dispose(), [clipboard]);

  // A canvas can hand its drawing to a worker only once, so each mount
  // (including React's development double mount) creates its own.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = document.createElement('canvas');
    canvas.className = styles.canvas ?? '';
    host.append(canvas);
    canvasRef.current = canvas;
    // Fails while the machine is not running; the app remounts the screen
    // when it tries again.
    machine.attachDisplay(canvas.transferControlToOffscreen()).catch(() => undefined);
    return () => {
      machine.detachDisplay();
      canvas.remove();
      canvasRef.current = null;
    };
  }, []);

  // One guest pixel per CSS pixel. The guest screen follows the window size
  // a moment after it changes; until then a larger screen is scaled down.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const layout = () => {
      const canvas = canvasRef.current;
      const current = displayRef.current;
      if (canvas && current?.width && current.height) {
        const scale = Math.min(
          1,
          host.clientWidth / current.width,
          host.clientHeight / current.height,
        );
        canvas.style.width = `${Math.floor(current.width * scale)}px`;
        canvas.style.height = `${Math.floor(current.height * scale)}px`;
      }
    };
    layout();
    const observer = new ResizeObserver(() => {
      layout();
      resizeRef.current(host.clientWidth, host.clientHeight);
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
    };
  }, [display?.width, display?.height]);

  // Keys held while focus leaves would otherwise repeat in the guest forever.
  const releaseKeys = useCallback(() => {
    const codes = [...pressed.current].flatMap((code) => scancodes(code, false) ?? []);
    pressed.current.clear();
    if (codes.length) clipboard.keys(codes);
  }, [clipboard]);

  useEffect(() => {
    if (focused) hostRef.current?.focus({ preventScroll: true });
    else releaseKeys();
  }, [focused, releaseKeys]);

  // Wheel events must be cancellable, which React's listener is not.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let distance = 0;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      distance +=
        event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * LINE_HEIGHT : event.deltaY;
      const steps = Math.trunc(distance / WHEEL_STEP);
      if (steps) {
        distance -= steps * WHEEL_STEP;
        machine.sendPointer({ wheel: steps });
      }
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      host.removeEventListener('wheel', onWheel);
    };
  }, []);

  // Buttons are sent with every event; the worker only passes on changes.
  const pointer = (event: PointerEvent) => {
    const canvas = canvasRef.current;
    const current = displayRef.current;
    if (!canvas || !current?.width) return;
    const rect = canvas.getBoundingClientRect();
    const scale = current.width / rect.width;
    const input: DisplayInput = { buttons: buttonsOf(event) };
    if (document.pointerLockElement === hostRef.current) {
      input.dx = event.movementX * scale;
      input.dy = event.movementY * scale;
    } else if (current.absolute) {
      input.x = Math.min(current.width - 1, Math.max(0, (event.clientX - rect.left) * scale));
      input.y = Math.min(current.height - 1, Math.max(0, (event.clientY - rect.top) * scale));
      // Any PS/2 movement makes the guest read the new position.
      input.dx = 1;
    } else {
      input.dx = event.movementX * scale;
      input.dy = event.movementY * scale;
    }
    machine.sendPointer(input);
  };

  return (
    <div
      ref={hostRef}
      className={styles.screen}
      tabIndex={0}
      onKeyDown={(event) => {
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
      }}
      onKeyUp={(event) => {
        const codes = scancodes(event.code, false);
        if (!codes) return;
        event.preventDefault();
        const modifiers = syncModifiers(pressed.current, event, event.code);
        pressed.current.delete(event.code);
        clipboard.keys([...modifiers, ...codes]);
        // Browsers on macOS send no keyup for keys released while Command
        // is held, so release everything with it.
        if (event.key === 'Meta') releaseKeys();
      }}
      onBlur={releaseKeys}
      onPaste={(event) => {
        event.preventDefault();
        void clipboard.paste(event.clipboardData.getData('text/plain'));
      }}
      onPointerDown={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        // Without absolute positions the guest pointer drifts away from
        // the host's, so capture the mouse instead.
        if (displayRef.current?.graphical && !displayRef.current.absolute) {
          void event.currentTarget.requestPointerLock();
        }
        pointer(event.nativeEvent);
      }}
      onPointerUp={(event) => {
        pointer(event.nativeEvent);
        // The click may have selected (and so copied) text.
        clipboard.copySoon();
      }}
      onPointerMove={(event) => {
        pointer(event.nativeEvent);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    />
  );
}
