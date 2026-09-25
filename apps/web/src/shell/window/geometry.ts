/** Pure window geometry: placement, clamping, maximising and snapping. */

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export type SnapZone = 'left' | 'right' | 'top' | null;

/** Part of a window that must stay on screen so it can be grabbed again. */
const MIN_VISIBLE = 96;
const CASCADE_STEP = 28;

/** Fits a requested size inside the work area, respecting a minimum. */
export function fitSize(requested: Size, area: Bounds, min: Size): Size {
  return {
    width: Math.max(Math.min(requested.width, area.width - 16), Math.min(min.width, area.width)),
    height: Math.max(
      Math.min(requested.height, area.height - 16),
      Math.min(min.height, area.height),
    ),
  };
}

/**
 * Centres a new window slightly above the middle of the work area and
 * cascades it relative to the number of already open windows.
 */
export function initialBounds(requested: Size, area: Bounds, min: Size, index: number): Bounds {
  const size = fitSize(requested, area, min);
  const baseX = area.x + (area.width - size.width) / 2;
  const baseY = area.y + Math.max(0, (area.height - size.height) * 0.4);
  const steps = Math.max(
    1,
    Math.floor(Math.min(area.width - size.width, area.height - size.height) / CASCADE_STEP),
  );
  const offset = (index % steps) * CASCADE_STEP;
  return clampBounds(
    {
      x: Math.round(baseX + offset),
      y: Math.round(baseY + offset),
      width: Math.round(size.width),
      height: Math.round(size.height),
    },
    area,
  );
}

/** Keeps the title bar inside the work area and part of the window visible. */
export function clampBounds(bounds: Bounds, area: Bounds): Bounds {
  const minX = area.x - bounds.width + MIN_VISIBLE;
  const maxX = area.x + area.width - MIN_VISIBLE;
  const maxY = area.y + area.height - 40;
  return {
    x: Math.round(Math.min(Math.max(bounds.x, minX), maxX)),
    y: Math.round(Math.min(Math.max(bounds.y, area.y), maxY)),
    width: Math.round(bounds.width),
    height: Math.round(bounds.height),
  };
}

export function maximizedBounds(area: Bounds): Bounds {
  return { ...area };
}

export function snapBounds(zone: Exclude<SnapZone, null>, area: Bounds): Bounds {
  const half = Math.round(area.width / 2);
  switch (zone) {
    case 'left':
      return { x: area.x, y: area.y, width: half, height: area.height };
    case 'right':
      return { x: area.x + half, y: area.y, width: area.width - half, height: area.height };
    case 'top':
      return maximizedBounds(area);
  }
}

/** Which snap zone a dragged window's pointer is in, if any. */
export function detectSnapZone(
  pointer: { x: number; y: number },
  viewport: Size,
  topEdge: number,
): SnapZone {
  const edge = 6;
  if (pointer.x <= edge) return 'left';
  if (pointer.x >= viewport.width - edge) return 'right';
  if (pointer.y <= topEdge + 2) return 'top';
  return null;
}

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** New bounds after dragging a resize handle by (dx, dy). */
export function resizeBounds(
  start: Bounds,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  min: Size,
  area: Bounds,
): Bounds {
  let { x, y, width, height } = start;
  if (edge.includes('e')) width = Math.max(min.width, start.width + dx);
  if (edge.includes('s')) height = Math.max(min.height, start.height + dy);
  if (edge.includes('w')) {
    width = Math.max(min.width, start.width - dx);
    x = start.x + start.width - width;
  }
  if (edge.includes('n')) {
    const top = Math.max(area.y, start.y + dy);
    height = Math.max(min.height, start.y + start.height - top);
    y = start.y + start.height - height;
  }
  return { x, y, width, height };
}
