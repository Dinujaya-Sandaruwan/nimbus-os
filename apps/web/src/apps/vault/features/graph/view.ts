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
/** Kept between what's fitted and anything sitting over the graph. */
const FIT_CLEAR = 16;

/** How much of each side of the window is under something, and so no place to fit into. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const NO_INSETS: Insets = { left: 0, right: 0, top: 0, bottom: 0 };

/**
 * The sides to keep clear so that nothing fitted ends up under these boxes. Each box gives
 * up whichever side costs the window least: a tall key takes from the left, a wide bar from
 * the top.
 */
export function insetsFrom(
  boxes: Iterable<{ left: number; right: number; top: number; bottom: number }>,
  width: number,
  height: number,
): Insets {
  const insets = { ...NO_INSETS };
  for (const { left, right, top, bottom } of boxes) {
    const choices: [keyof Insets, number, number][] = [
      ['left', right, width],
      ['right', width - left, width],
      ['top', bottom, height],
      ['bottom', height - top, height],
    ];
    const [side, room] = choices.reduce((best, next) =>
      next[1] / next[2] < best[1] / best[2] ? next : best,
    );
    insets[side] = Math.max(insets[side], room);
  }
  return insets;
}

const within = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

/** The view that fits these points in a window of this size, or null without any. */
export function fitted(
  points: Iterable<{ x: number; y: number }>,
  width: number,
  height: number,
  insets: Insets = NO_INSETS,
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
  const clear = (inset: number) =>
    inset > 0 ? Math.max(FIT_MARGIN, inset + FIT_CLEAR) : FIT_MARGIN;
  const [clearLeft, clearRight] = [clear(insets.left), clear(insets.right)];
  const [clearTop, clearBottom] = [clear(insets.top), clear(insets.bottom)];
  const scale = within(
    Math.min(
      (width - clearLeft - clearRight) / Math.max(1, right - left),
      (height - clearTop - clearBottom) / Math.max(1, bottom - top),
      FIT_MOST_ZOOM,
    ),
  );
  return {
    scale,
    x: (-(left + right) / 2) * scale + (clearLeft - clearRight) / 2,
    y: (-(top + bottom) / 2) * scale + (clearTop - clearBottom) / 2,
  };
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

/** Whether two views look the same on screen. */
export const sameView = (a: View, b: View) =>
  Math.abs(a.scale - b.scale) < 0.001 && Math.abs(a.x - b.x) < 0.2 && Math.abs(a.y - b.y) < 0.2;

/** A view on its way to another, each part taking the same share so what's under the pointer stays. */
export function stepView(view: View, target: View, ms: number): View {
  const share = smoothing(ms, 70);
  const next = {
    x: view.x + (target.x - view.x) * share,
    y: view.y + (target.y - view.y) * share,
    scale: view.scale + (target.scale - view.scale) * share,
  };
  return sameView(next, target) ? target : next;
}

const WHEEL_ZOOM = 0.0015;
/** Pinching sends far smaller steps than a wheel, so it counts for more. */
const PINCH_ZOOM = 0.01;
const LINE_PX = 16;

/** How much a wheel or pinch event zooms by. */
export function wheelFactor({
  deltaY,
  deltaMode,
  ctrlKey,
}: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>): number {
  const pixels = deltaMode === 1 ? deltaY * LINE_PX : deltaY;
  return Math.exp(-pixels * (ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM));
}
