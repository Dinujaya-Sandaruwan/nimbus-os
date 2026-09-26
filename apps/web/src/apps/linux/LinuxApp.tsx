import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

import type { AppProps } from '@/apps/types';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';
import type { XWindowInfo } from '@/system/linux/protocol';
import { send, whenGone } from '@/system/linux/session';
import { useLinuxStore } from '@/system/linux/store';
import { useWindowsStore } from '@/stores/windows';

import { cssCursor } from './cursors';
import { buttonsOf, NO_BUTTONS, pointAt, pointAtRoot, wheelSender } from './input';
import styles from './Linux.module.css';
import { useKeyboard } from './useKeyboard';
import { usePlacement } from './usePlacement';
import { useSurface } from './useSurface';

/** How long a program gets to close its window (it may ask to save first). */
const CLOSE_WAIT = 5000;

/** A Linux program's X window, shown and driven as a Nimbus window. */
export default function LinuxApp({ windowId, args }: AppProps) {
  const xid = typeof args?.xid === 'number' ? args.xid : null;
  const info = useLinuxStore((state) => (xid === null ? undefined : state.windows[xid]?.info));
  const handle = useWindow();

  // Nothing to show, e.g. a window left from before the program exited.
  useEffect(() => {
    if (!info) handle.close();
  }, [info, handle]);

  if (xid === null || !info) return null;
  return <LinuxWindow key={xid} xid={xid} info={info} windowId={windowId} />;
}

interface LinuxWindowProps {
  xid: number;
  info: XWindowInfo;
  windowId: string;
}

function LinuxWindow({ xid, info, windowId }: LinuxWindowProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handle = useWindow();
  const hidden = useWindowsStore((state) => {
    const entry = state.windows[windowId];
    return !entry || entry.minimized || entry.space !== state.activeSpace;
  });
  const cursor = useLinuxStore((state) => cssCursor(state.cursor));

  useSurface(xid, info, hostRef, styles.surface ?? '', hidden);
  usePlacement(xid, hostRef);
  const { clipboard, handlers } = useKeyboard(handle.focused, hostRef);

  // Closing asks the program, which may ask to save first or refuse.
  useCloseGuard(() => {
    send({ kind: 'close', id: xid });
    return whenGone(xid, CLOSE_WAIT);
  });

  // While the pointer is down: where it is, and whether the window is
  // being moved for the program (which then gets no pointer input).
  const pointer = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragging = useRef(false);

  // Programs that draw their own title bar ask for the window to be moved.
  useEffect(
    () =>
      useLinuxStore.subscribe((state) => {
        const request = state.moveRequest;
        const host = hostRef.current;
        if (request?.xid !== xid || !host) return;
        useLinuxStore.setState({ moveRequest: null });
        const down = pointer.current;
        if (request.edge !== 8 || !down || dragging.current) return;
        // The program holds the button in X; let it go there.
        pointAt(down.x, down.y, NO_BUTTONS);
        dragging.current = true;
        handle.startDrag({
          button: 0,
          clientX: down.x,
          clientY: down.y,
          pointerId: down.id,
          currentTarget: host,
          target: host,
          preventDefault: () => undefined,
          stopPropagation: () => undefined,
        } as unknown as ReactPointerEvent<HTMLElement>);
      }),
    [xid, handle],
  );

  // Wheel events must be cancellable, which React's listener is not.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = wheelSender();
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      host.removeEventListener('wheel', onWheel);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={styles.window}
      style={{ cursor }}
      tabIndex={0}
      data-linux-surface=""
      {...handlers}
      onPointerDown={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        pointAt(event.clientX, event.clientY, buttonsOf(event));
      }}
      onPointerMove={(event) => {
        if (pointer.current) {
          pointer.current = { ...pointer.current, x: event.clientX, y: event.clientY };
        }
        if (!dragging.current) pointAt(event.clientX, event.clientY, buttonsOf(event));
      }}
      onPointerUp={(event) => {
        pointer.current = event.buttons ? pointer.current : null;
        if (dragging.current) {
          dragging.current = event.buttons !== 0;
          return;
        }
        pointAt(event.clientX, event.clientY, buttonsOf(event));
        // The click may have selected (and so copied) text.
        clipboard.copySoon();
      }}
      onPointerCancel={() => {
        pointer.current = null;
        dragging.current = false;
      }}
      onPointerLeave={(event) => {
        if (!event.buttons && !dragging.current) pointAtRoot();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    />
  );
}
