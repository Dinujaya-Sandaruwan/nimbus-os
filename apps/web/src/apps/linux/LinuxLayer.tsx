import { useEffect, useRef } from 'react';

import { useLayoutStore } from '@/stores/layout';
import { startCatalog } from '@/system/linux/catalog';
import { resizeX, screenSizeFor } from '@/system/linux/display';
import type { XRect } from '@/system/linux/protocol';
import { ensureRunning, resumeLinux } from '@/system/linux/session';
import { useLinuxStore } from '@/system/linux/store';
import { startSync } from '@/system/linux/sync';
import { machine } from '@/system/vm/machine';

import { cssCursor } from './cursors';
import { buttonsOf, pointAt, pointAtRoot, wheelSender } from './input';
import styles from './Linux.module.css';
import { registerLinuxApps } from './manifests';
import { useSurface } from './useSurface';

// Before anything can report a window, so their apps exist when they open.
registerLinuxApps();

/** The X screen follows the page size this long after it stops changing. */
const RESIZE_DELAY = 500;
/**
 * X starts this long after the desktop, so programs started from the
 * Terminal find it, without slowing the desktop down as it appears.
 */
const START_DELAY = 3000;

/**
 * Linux apps on the desktop: finds the installed ones, starts X (or
 * reconnects to programs left running), keeps the X screen the size of the
 * page, and shows menus and tooltips above every window.
 */
export function LinuxLayer() {
  useEffect(() => {
    startSync();
    // Installed apps first, so windows left running are matched to them.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unmounted = false;
    void startCatalog()
      .then(resumeLinux)
      .then(() => {
        if (!unmounted) timer = setTimeout(() => void ensureRunning(), START_DELAY);
      });
    return () => {
      unmounted = true;
      clearTimeout(timer);
    };
  }, []);

  useScreenSize();
  useDismissPopups();

  const popups = useLinuxStore((state) => state.popups);
  return (
    <div className={styles.popups}>
      {Object.entries(popups).map(([id, rect]) => (
        <Popup key={id} id={Number(id)} rect={rect} />
      ))}
    </div>
  );
}

function useScreenSize() {
  const viewport = useLayoutStore((state) => state.viewport);
  const running = useLinuxStore((state) => state.status === 'running');
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => {
      const memory = machine.display?.memory;
      const size = screenSizeFor(viewport.width, viewport.height, memory);
      const screen = useLinuxStore.getState().screen;
      if (screen?.width === size.width && screen.height === size.height) return;
      void resizeX(size).catch(() => undefined);
    }, RESIZE_DELAY);
    return () => clearTimeout(timer);
  }, [viewport, running]);
}

/** A click anywhere but in Linux windows closes their menus, as in X. */
function useDismissPopups() {
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!Object.keys(useLinuxStore.getState().popups).length) return;
      if (event.target instanceof Element && event.target.closest('[data-linux-surface]')) return;
      pointAtRoot(true);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, []);
}

function Popup({ id, rect }: { id: number; rect: XRect }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const cursor = useLinuxStore((state) => cssCursor(state.cursor));
  useSurface(id, rect, hostRef, styles.surface ?? '');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = wheelSender();
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      host.removeEventListener('wheel', onWheel);
    };
  }, []);

  const point = (event: React.PointerEvent) => {
    pointAt(event.clientX, event.clientY, buttonsOf(event));
  };
  return (
    <div
      ref={hostRef}
      className={styles.popup}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, cursor }}
      data-linux-surface=""
      onPointerDown={(event) => {
        // Keep keyboard focus in the window the menu belongs to.
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        point(event);
      }}
      onPointerMove={point}
      onPointerUp={point}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    />
  );
}
