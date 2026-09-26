import { useEffect, useRef, useState } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { launchApp } from '@/system/launch';
import { machine } from '@/system/vm/machine';
import type { DisplayState } from '@/system/vm/worker/types';
import { useSessionStore } from '@/stores/session';

import styles from './Display.module.css';
import { Screen } from './Screen';
import { resizeDesktop, screenSizeFor, startDesktop, type ScreenSize } from './session';

type Status =
  | { kind: 'starting' }
  | { kind: 'running' }
  | { kind: 'failed'; unsupported: boolean; message: string };

/** How long the window size must settle before the guest screen follows it. */
const RESIZE_DELAY = 400;

/**
 * The Linux graphical desktop: X with the JWM window manager on the
 * emulated VGA card, started when the window opens. The guest screen
 * follows the window size.
 */
export default function DisplayApp() {
  const window = useWindow();
  const user = useSessionStore((s) => s.user);
  const [display, setDisplay] = useState<DisplayState | null>(() => machine.display);
  const [status, setStatus] = useState<Status>({ kind: 'starting' });
  const [attempt, setAttempt] = useState(0);
  const hostSize = useRef<ScreenSize | null>(null);

  useEffect(() => machine.events.on('display', setDisplay), []);

  useEffect(() => {
    let cancelled = false;
    // Starting waits for the first host size so X comes up at the right size.
    const start = () => {
      const size = hostSize.current;
      if (!size) {
        timer = setTimeout(start, 50);
        return;
      }
      void startDesktop(user, size).then((result) => {
        if (cancelled) return;
        setStatus(result.ok ? { kind: 'running' } : { kind: 'failed', ...result });
        // The window may have been resized while X was starting.
        const latest = hostSize.current;
        if (result.ok && latest && (latest.width !== size.width || latest.height !== size.height)) {
          void resizeDesktop(latest);
        }
      });
    };
    let timer = setTimeout(start, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [user, attempt]);

  // Follow the window size once the window stops changing.
  const resizeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const running = status.kind === 'running';
  const onHostResize = (width: number, height: number) => {
    hostSize.current = screenSizeFor(width, height);
    clearTimeout(resizeTimer.current);
    if (!running) return;
    resizeTimer.current = setTimeout(() => {
      const size = hostSize.current;
      const current = display;
      if (size && (size.width !== current?.width || size.height !== current.height)) {
        void resizeDesktop(size);
      }
    }, RESIZE_DELAY);
  };
  useEffect(() => () => clearTimeout(resizeTimer.current), []);

  const ready = running && display?.graphical;

  return (
    <div className={styles.root}>
      <Screen
        key={attempt}
        display={display}
        focused={window.focused}
        onHostResize={onHostResize}
      />
      {!ready && (
        <div className={styles.overlay}>
          {status.kind === 'failed' ? (
            <>
              <p className={styles.title}>
                {status.unsupported ? 'No graphical desktop' : 'The desktop did not start'}
              </p>
              <p className={styles.message}>{status.message}</p>
              {status.unsupported ? (
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => launchApp('settings', { pane: 'general' })}
                >
                  Open Settings
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => {
                    setStatus({ kind: 'starting' });
                    setAttempt((n) => n + 1);
                  }}
                >
                  Try Again
                </button>
              )}
            </>
          ) : (
            <>
              <div className={styles.spinner} />
              <p className={styles.message}>Starting the desktop…</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
