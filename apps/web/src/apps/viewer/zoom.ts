/** Zoom arithmetic for the Viewer, kept pure for testing. */

export const MIN_SCALE = 0.05;
export const MAX_SCALE = 16;
const STEPS = [0.05, 0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8, 12, 16];

export interface Size {
  width: number;
  height: number;
}

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** Largest scale at which the content fits the view, never enlarging it. */
export function fitScale(content: Size, view: Size, padding = 24): number {
  if (content.width <= 0 || content.height <= 0) return 1;
  const available = {
    width: Math.max(1, view.width - padding * 2),
    height: Math.max(1, view.height - padding * 2),
  };
  return Math.min(1, available.width / content.width, available.height / content.height);
}

/** Scale at which the content fills the view's width (for documents). */
export function fitWidthScale(contentWidth: number, viewWidth: number, padding = 24): number {
  if (contentWidth <= 0) return 1;
  return clampScale((viewWidth - padding * 2) / contentWidth);
}

/** The next preset zoom step above or below `scale`. */
export function stepScale(scale: number, direction: 1 | -1): number {
  if (direction > 0) return STEPS.find((step) => step > scale + 1e-3) ?? MAX_SCALE;
  return [...STEPS].reverse().find((step) => step < scale - 1e-3) ?? MIN_SCALE;
}

/** Content size after rotating by a multiple of 90°. */
export function rotatedSize(size: Size, rotation: number): Size {
  return rotation % 180 === 0 ? size : { width: size.height, height: size.width };
}

/**
 * New scroll position that keeps the point under the pointer in place
 * when zooming from `from` to `to` scale.
 */
export function zoomAround(
  scroll: { left: number; top: number },
  pointer: { x: number; y: number },
  from: number,
  to: number,
): { left: number; top: number } {
  const ratio = to / from;
  return {
    left: (scroll.left + pointer.x) * ratio - pointer.x,
    top: (scroll.top + pointer.y) * ratio - pointer.y,
  };
}

export function formatScale(scale: number): string {
  return `${Math.round(scale * 100)}%`;
}
