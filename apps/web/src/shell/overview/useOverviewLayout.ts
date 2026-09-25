import { useMemo } from 'react';

import { MENUBAR_HEIGHT, useLayoutStore, useWorkArea } from '@/stores/layout';
import { useWindowsStore } from '@/stores/windows';

import type { Bounds } from '../window/geometry';

import { overviewLayout } from './layout';

/** Height of the desktops bar at the top of the overview. */
export const SPACES_BAR_HEIGHT = 128;

/** Target rectangles for the windows of the active desktop in the overview. */
export function useOverviewLayout(): Map<string, Bounds> {
  const windows = useWindowsStore((s) => s.windows);
  const activeSpace = useWindowsStore((s) => s.activeSpace);
  const viewport = useLayoutStore((s) => s.viewport);
  const work = useWorkArea();
  const bottom = work.y + work.height;

  return useMemo(() => {
    const items = Object.values(windows)
      .filter((w) => w.space === activeSpace && !w.minimized)
      .map((w) => ({
        id: w.id,
        bounds:
          w.mode === 'fullscreen'
            ? { x: 0, y: 0, width: viewport.width, height: viewport.height }
            : w.bounds,
      }));
    const top = MENUBAR_HEIGHT + SPACES_BAR_HEIGHT;
    return overviewLayout(items, {
      x: 24,
      y: top,
      width: viewport.width - 48,
      height: Math.max(120, bottom - top - 12),
    });
  }, [windows, activeSpace, viewport, bottom]);
}

/** CSS transform moving a window from `from` to `to` (origin top left). */
export function overviewTransform(from: Bounds, to: Bounds): string {
  const scale = to.width / from.width;
  const x = to.x - from.x * scale;
  const y = to.y - from.y * scale;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}
