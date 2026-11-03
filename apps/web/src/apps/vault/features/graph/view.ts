/** Where the graph sits in its window: a shift from the centre, and a zoom. */
export interface View {
  x: number;
  y: number;
  scale: number;
}

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 6;
const FIT_MARGIN = 48;
const FIT_MOST_ZOOM = 1.6;

const within = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

/** The view that fits these points in a window of this size, or null without any. */
export function fitted(
  points: Iterable<{ x: number; y: number }>,
  width: number,
  height: number,
): View | null {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const { x, y } of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (left === Infinity) return null;
  const scale = within(
    Math.min(
      (width - FIT_MARGIN * 2) / Math.max(1, right - left),
      (height - FIT_MARGIN * 2) / Math.max(1, bottom - top),
      FIT_MOST_ZOOM,
    ),
  );
  return { scale, x: (-(left + right) / 2) * scale, y: (-(top + bottom) / 2) * scale };
}

/** Zoomed by a factor, keeping what's at (px, py) from the window's centre where it is. */
export function zoomedAt(view: View, px: number, py: number, factor: number): View {
  const scale = within(view.scale * factor);
  return {
    scale,
    x: px - ((px - view.x) * scale) / view.scale,
    y: py - ((py - view.y) * scale) / view.scale,
  };
}

/** How much a value moving smoothly takes off what's left, for a frame this long. */
const smoothing = (ms: number, tau: number) => 1 - Math.exp(-ms / tau);

/** A number on its way to a target, getting there in about a tenth of a second. */
export function approach(value: number, target: number, ms: number, tau = 45): number {
  const next = value + (target - value) * smoothing(ms, tau);
  return Math.abs(target - next) < 0.004 ? target : next;
}
