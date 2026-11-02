import { AnimatePresence, motion } from 'framer-motion';
import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';

import { useLayoutStore, getWorkArea } from '@/stores/layout';
import { useWindowsStore, type WindowEntry } from '@/stores/windows';

import { useOverview } from '../overview/overview-store';
import { overviewTransform, useOverviewLayout } from '../overview/useOverviewLayout';

import { snapBounds, type Bounds } from './geometry';
import { useSnapPreview } from './snap-preview';
import { Window } from './Window';
import styles from './WindowManager.module.css';

/**
 * Renders every window. Windows are kept in a stable DOM order (by id) and
 * stacked with z-index, because moving DOM nodes would reload iframes and
 * reset app state. The z-index goes on each window's layer: the layer is
 * transformed, so anything set further in only counts inside it. In the
 * overview, that layer is transformed into its grid slot while the window
 * keeps running.
 */
export function WindowManager() {
  const windows = useWindowsStore((s) => s.windows);
  const order = useWindowsStore((s) => s.order);
  const focusedId = useWindowsStore((s) => s.focusedId);
  const activeSpace = useWindowsStore((s) => s.activeSpace);
  const overview = useOverview((s) => s.open);
  const layout = useOverviewLayout();
  const viewport = useLayoutStore((s) => s.viewport);
  const [drag, setDrag] = useState<OverviewDrag | null>(null);
  const ids = Object.keys(windows).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));

  const boundsOf = (entry: WindowEntry): Bounds =>
    entry.mode === 'fullscreen'
      ? { x: 0, y: 0, width: viewport.width, height: viewport.height }
      : entry.bounds;

  return (
    <div className={styles.layer} data-overview={overview || undefined}>
      <SnapPreview />
      <AnimatePresence>
        {ids.map((id) => {
          const entry = windows[id];
          if (!entry) return null;
          const target = overview ? layout.get(id) : undefined;
          const dragging = drag?.id === id;
          const style: CSSProperties & Record<string, unknown> = {
            '--space-offset': entry.space - activeSpace,
            zIndex: order.indexOf(id) + 1,
          };
          if (target) {
            style.transform = overviewTransform(
              boundsOf(entry),
              dragging ? draggedRect(target, drag) : target,
            );
            style.transformOrigin = '0 0';
            if (dragging) style.transition = 'transform 90ms linear';
          }
          return (
            <div
              key={id}
              className={styles.space}
              data-offscreen={entry.space !== activeSpace || undefined}
              data-in-overview={target ? true : undefined}
              style={style}
            >
              <Window entry={entry} focused={focusedId === id} />
            </div>
          );
        })}
      </AnimatePresence>
      {overview &&
        [...layout.entries()].map(([id, rect]) => (
          <OverviewHitArea
            key={id}
            id={id}
            rect={rect}
            offset={drag?.id === id ? drag : null}
            onDrag={(next) => setDrag({ id, ...next })}
            onDragEnd={() => setDrag(null)}
          />
        ))}
    </div>
  );
}

interface OverviewDrag {
  id: string;
  /** Current pointer position. */
  x: number;
  y: number;
  /** Where the pointer grabbed the window, relative to its overview rect. */
  grabX: number;
  grabY: number;
}

/** A dragged window shrinks around the pointer so desktops stay visible. */
const DRAG_SCALE = 0.45;

function draggedRect(target: Bounds, drag: Omit<OverviewDrag, 'id'>): Bounds {
  return {
    x: drag.x - drag.grabX * DRAG_SCALE,
    y: drag.y - drag.grabY * DRAG_SCALE,
    width: target.width * DRAG_SCALE,
    height: target.height * DRAG_SCALE,
  };
}

/** Captures hover, click and drag for one window while in the overview. */
function OverviewHitArea({
  id,
  rect,
  offset,
  onDrag,
  onDragEnd,
}: {
  id: string;
  rect: Bounds;
  offset: Omit<OverviewDrag, 'id'> | null;
  onDrag: (drag: Omit<OverviewDrag, 'id'>) => void;
  onDragEnd: () => void;
}) {
  const setHovered = useOverview((s) => s.setHovered);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY };
    let moved = false;
    let dropTarget: HTMLElement | null = null;

    const targetAt = (x: number, y: number) =>
      document
        .elementsFromPoint(x, y)
        .find(
          (el): el is HTMLElement =>
            el instanceof HTMLElement && el.dataset.spaceIndex !== undefined,
        ) ?? null;

    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      onDrag({ x: e.clientX, y: e.clientY, grabX: start.x - rect.x, grabY: start.y - rect.y });
      const next = targetAt(e.clientX, e.clientY);
      if (next !== dropTarget) {
        dropTarget?.removeAttribute('data-drop-target');
        next?.setAttribute('data-drop-target', '');
        dropTarget = next;
      }
    };
    const onUp = () => {
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      dropTarget?.removeAttribute('data-drop-target');
      onDragEnd();
      const store = useWindowsStore.getState();
      if (!moved) {
        store.focus(id);
        useOverview.getState().close();
      } else if (dropTarget) {
        store.moveToSpace(id, Number(dropTarget.dataset.spaceIndex));
      }
    };
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onUp);
  };

  const shown = offset ? draggedRect(rect, offset) : rect;
  return (
    <div
      className={styles.hit}
      data-dragging={offset ? true : undefined}
      style={{ left: shown.x, top: shown.y, width: shown.width, height: shown.height }}
      onPointerEnter={() => setHovered(id)}
      onPointerLeave={() => setHovered(null)}
      onPointerDown={onPointerDown}
    />
  );
}

function SnapPreview() {
  const zone = useSnapPreview((s) => s.zone);
  const bounds = zone ? snapBounds(zone, getWorkArea()) : null;
  return (
    <AnimatePresence>
      {bounds && (
        <motion.div
          className={styles.snap}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1, ...bounds }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
          style={{ left: 0, top: 0 }}
        />
      )}
    </AnimatePresence>
  );
}
