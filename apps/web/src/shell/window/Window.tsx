import { animate, motion, useMotionValue, type MotionValue } from 'framer-motion';
import {
  createElement,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import { getApp, getAppComponent } from '@/apps/registry';
import { getWorkArea, useLayoutStore } from '@/stores/layout';
import { useSettingsStore } from '@/stores/settings';
import { setCloseGuard, useWindowsStore, type WindowEntry } from '@/stores/windows';

import { dockRectFor, dockTargetFor } from '../dock/targets';
import { captureElement } from '../genie/capture';
import { GENIE_RESTORE_MS, genieSupported, playGenie } from '../genie/genie';

import {
  detectSnapZone,
  resizeBounds,
  type Bounds,
  type ResizeEdge,
  type SnapZone,
} from './geometry';
import { AppErrorBoundary } from './AppErrorBoundary';
import { useSnapPreview } from './snap-preview';
import styles from './Window.module.css';
import { WindowChrome } from './WindowChrome';
import { WindowContext, type WindowHandle } from './WindowContext';

const SPRING = { type: 'spring', stiffness: 520, damping: 44, mass: 0.9 } as const;
const EDGES: ResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

interface WindowProps {
  entry: WindowEntry;
  focused: boolean;
}

interface Geometry {
  x: MotionValue<number>;
  y: MotionValue<number>;
  width: MotionValue<number>;
  height: MotionValue<number>;
}

function readBounds(g: Geometry): Bounds {
  return { x: g.x.get(), y: g.y.get(), width: g.width.get(), height: g.height.get() };
}

/** Marks the document while a window is dragged so iframes don't eat events. */
function setDragging(active: boolean) {
  document.body.toggleAttribute('data-window-drag', active);
}

export function Window({ entry, focused }: WindowProps) {
  const viewport = useLayoutStore((s) => s.viewport);
  const target: Bounds = useMemo(
    () =>
      entry.mode === 'fullscreen'
        ? { x: 0, y: 0, width: viewport.width, height: viewport.height }
        : entry.bounds,
    [entry.mode, entry.bounds, viewport],
  );

  const x = useMotionValue(target.x);
  const y = useMotionValue(target.y);
  const width = useMotionValue(target.width);
  const height = useMotionValue(target.height);
  const geometry = useMemo(() => ({ x, y, width, height }), [x, y, width, height]);
  const interacting = useRef(false);

  // Follow bounds changes from the store (maximise, snap, restore) with a
  // spring, except while the user is dragging or resizing.
  useEffect(() => {
    if (interacting.current) return;
    const controls = [
      animate(x, target.x, SPRING),
      animate(y, target.y, SPRING),
      animate(width, target.width, SPRING),
      animate(height, target.height, SPRING),
    ];
    return () => controls.forEach((c) => c.stop());
  }, [target, x, y, width, height]);

  const store = useWindowsStore;
  const id = entry.id;

  const dragRef = useRef<(event: ReactPointerEvent<HTMLElement>) => void>(() => undefined);
  // What is shown, which lags behind the store while a genie effect plays.
  const [hidden, setHidden] = useState(entry.minimized);
  // An app can't take keyboard focus until its window shows again.
  const appFocused = focused && !hidden;
  const handle: WindowHandle = useMemo(
    () => ({
      id,
      focused: appFocused,
      setTitle: (title) => store.getState().setTitle(id, title),
      close: () => store.getState().close(id),
      minimize: () => store.getState().minimize(id),
      toggleMaximize: () => store.getState().toggleMaximize(id),
      startDrag: (event) => dragRef.current(event),
      setCloseGuard: (guard) => setCloseGuard(id, guard),
    }),
    [id, appFocused, store],
  );

  /* ---------------------------------------------------------------- drag */

  const onTitlebarPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0 || entry.mode === 'fullscreen') return;
      const titlebar = event.currentTarget;
      titlebar.setPointerCapture(event.pointerId);
      store.getState().focus(id);

      const startPointer = { x: event.clientX, y: event.clientY };
      let start = readBounds(geometry);
      let restoredFromMaximized = entry.mode === 'maximized' || entry.restoreBounds !== null;
      let moved = false;
      let zone: SnapZone = null;
      const topEdge = getWorkArea().y;

      const onMove = (e: PointerEvent) => {
        const dx = e.clientX - startPointer.x;
        const dy = e.clientY - startPointer.y;
        if (!moved && Math.hypot(dx, dy) < 3) return;
        if (!moved) {
          moved = true;
          interacting.current = true;
          setDragging(true);
        }
        // Dragging a maximised or snapped window restores its size under
        // the pointer, keeping the grab point proportionally in place.
        if (restoredFromMaximized && entry.restoreBounds) {
          restoredFromMaximized = false;
          const restore = entry.restoreBounds;
          const ratio = (startPointer.x - start.x) / start.width;
          start = {
            x: startPointer.x - restore.width * ratio,
            y: start.y,
            width: restore.width,
            height: restore.height,
          };
          animate(width, restore.width, { duration: 0.18 });
          animate(height, restore.height, { duration: 0.18 });
        }
        x.set(start.x + dx);
        y.set(Math.max(topEdge, start.y + dy));
        zone = entry.resizable
          ? detectSnapZone({ x: e.clientX, y: e.clientY }, viewport, topEdge)
          : null;
        useSnapPreview.getState().show(zone);
      };

      const onUp = () => {
        titlebar.removeEventListener('pointermove', onMove);
        titlebar.removeEventListener('pointerup', onUp);
        titlebar.removeEventListener('pointercancel', onUp);
        useSnapPreview.getState().show(null);
        setDragging(false);
        if (!moved) return;
        interacting.current = false;
        const state = store.getState();
        if (zone) state.snap(id, zone);
        else state.setBounds(id, readBounds(geometry));
      };

      titlebar.addEventListener('pointermove', onMove);
      titlebar.addEventListener('pointerup', onUp);
      titlebar.addEventListener('pointercancel', onUp);
    },
    [
      entry.mode,
      entry.restoreBounds,
      entry.resizable,
      geometry,
      id,
      store,
      viewport,
      x,
      y,
      width,
      height,
    ],
  );

  useEffect(() => {
    dragRef.current = onTitlebarPointerDown;
  }, [onTitlebarPointerDown]);

  /* -------------------------------------------------------------- resize */

  const onResizePointerDown = (edge: ResizeEdge) => (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const handleEl = event.currentTarget;
    handleEl.setPointerCapture(event.pointerId);
    store.getState().focus(id);
    interacting.current = true;
    setDragging(true);
    const start = readBounds(geometry);
    const origin = { x: event.clientX, y: event.clientY };
    const area = getWorkArea();

    const onMove = (e: PointerEvent) => {
      const next = resizeBounds(
        start,
        edge,
        e.clientX - origin.x,
        e.clientY - origin.y,
        entry.minSize,
        area,
      );
      x.set(next.x);
      y.set(next.y);
      width.set(next.width);
      height.set(next.height);
    };
    const onUp = () => {
      handleEl.removeEventListener('pointermove', onMove);
      handleEl.removeEventListener('pointerup', onUp);
      handleEl.removeEventListener('pointercancel', onUp);
      setDragging(false);
      interacting.current = false;
      store.getState().setBounds(id, readBounds(geometry));
    };
    handleEl.addEventListener('pointermove', onMove);
    handleEl.addEventListener('pointerup', onUp);
    handleEl.addEventListener('pointercancel', onUp);
  };

  /* ------------------------------------------------------------ minimise */

  const frameRef = useRef<HTMLDivElement>(null);
  const snapshot = useRef<HTMLCanvasElement | null>(null);
  /** A capture taken ahead of time while the pointer is over the controls. */
  const precapture = useRef<{ image: HTMLCanvasElement; at: number } | null>(null);
  const [hideStyle, setHideStyle] = useState<'genie' | 'scale'>('scale');

  useEffect(() => {
    let cancelled = false;
    const { reduceMotion, dockPosition } = useSettingsStore.getState();
    const useGenie = !reduceMotion && genieSupported();
    const element = frameRef.current;

    const minimise = async () => {
      const fresh = precapture.current;
      precapture.current = null;
      const image =
        fresh && performance.now() - fresh.at < 2000
          ? fresh.image
          : useGenie && element
            ? await captureElement(element)
            : null;
      if (cancelled) return;
      if (!image || !element) {
        setHideStyle('scale');
        setHidden(true);
        return;
      }
      snapshot.current = image;
      const from = element.getBoundingClientRect();
      setHideStyle('genie');
      setHidden(true);
      await playGenie({
        image,
        from: { x: from.left, y: from.top, width: from.width, height: from.height },
        to: dockRectFor(entry.appId),
        edge: dockPosition,
      });
    };

    const restore = async () => {
      const image = snapshot.current;
      if (useGenie && image && hideStyle === 'genie') {
        await playGenie({
          image,
          from: target,
          to: dockRectFor(entry.appId),
          edge: dockPosition,
          reverse: true,
          duration: GENIE_RESTORE_MS,
        });
      }
      if (!cancelled) setHidden(false);
    };

    if (entry.minimized && !hidden) void minimise();
    else if (!entry.minimized && hidden) void restore();
    return () => {
      cancelled = true;
    };
    // Only the minimised flag drives this; bounds are read when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.minimized]);

  /* ---------------------------------------------------------- rendering */

  const App = getAppComponent(entry.appId);
  const app = getApp(entry.appId);
  // Bumped to reopen an app that crashed: it remounts the error boundary.
  const [attempt, setAttempt] = useState(0);

  // Without the genie effect, minimising shrinks the window into its icon.
  const dock = hidden ? dockTargetFor(entry.appId) : null;
  const origin = dock
    ? {
        originX: (dock.x - target.x) / target.width,
        originY: (dock.y - target.y) / target.height,
      }
    : { originX: 0.5, originY: 0.5 };

  const canResize = entry.resizable && entry.mode !== 'fullscreen';

  return (
    <motion.div
      ref={frameRef}
      className={styles.frame}
      data-window-id={id}
      data-app={entry.appId}
      style={{ x, y, width, height, ...origin }}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={
        hidden
          ? hideStyle === 'genie'
            ? { opacity: 0, scale: 1, visibility: 'hidden', transition: { duration: 0 } }
            : { opacity: 0, scale: 0.06, transitionEnd: { visibility: 'hidden' } }
          : hideStyle === 'genie'
            ? { opacity: 1, scale: 1, visibility: 'visible', transition: { duration: 0.06 } }
            : { opacity: 1, scale: 1, visibility: 'visible' }
      }
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.16, ease: 'easeIn' } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      onPointerDownCapture={() => {
        if (!focused) store.getState().focus(id);
      }}
    >
      <WindowContext.Provider value={handle}>
        <WindowChrome
          title={entry.title}
          focused={focused}
          fullscreen={entry.mode === 'fullscreen'}
          canZoom={entry.resizable}
          titlebar={entry.titlebar ?? app?.window.titlebar}
          onClose={() => void store.getState().requestClose(id)}
          onMinimize={handle.minimize}
          onZoom={() => store.getState().toggleFullscreen(id)}
          onTitlebarPointerDown={onTitlebarPointerDown}
          onTitlebarDoubleClick={handle.toggleMaximize}
          onControlsHover={() => {
            const element = frameRef.current;
            if (!element || useSettingsStore.getState().reduceMotion || !genieSupported()) return;
            void captureElement(element).then((image) => {
              if (image) precapture.current = { image, at: performance.now() };
            });
          }}
        >
          {App && (
            <AppErrorBoundary
              key={attempt}
              name={app?.name ?? entry.title}
              onRetry={() => setAttempt((n) => n + 1)}
              onClose={() => void store.getState().requestClose(id)}
            >
              <Suspense fallback={<div className={styles.loading} />}>
                {/* App components are created once per app at module load
                    (see getAppComponent), so this does not remount. */}
                {createElement(App, { windowId: id, args: entry.args })}
              </Suspense>
            </AppErrorBoundary>
          )}
        </WindowChrome>
      </WindowContext.Provider>
      {canResize &&
        EDGES.map((edge) => (
          <div
            key={edge}
            className={styles.resize}
            data-edge={edge}
            onPointerDown={onResizePointerDown(edge)}
          />
        ))}
    </motion.div>
  );
}
