/**
 * Where things are on the timeline: frames to pixels and back at the
 * view's zoom and scroll, zooming around a point, and ruler spacing.
 */
import { fps, type FrameRate } from '../../shared/time';

/** Pixels per frame, from a whole hour in a few hundred pixels to single frames. */
export const MIN_ZOOM = 0.002;
export const MAX_ZOOM = 60;

export interface Viewport {
  zoom: number;
  scroll: number;
}

export function xOfFrame(frame: number, view: Viewport): number {
  return frame * view.zoom - view.scroll;
}

/** The frame boundary nearest to `x` pixels from the lanes' left edge. */
export function frameAtX(x: number, view: Viewport): number {
  return Math.max(0, Math.round((x + view.scroll) / view.zoom));
}

/** The frame under `x`, the one whose pixels it falls in. */
export function frameUnderX(x: number, view: Viewport): number {
  return Math.max(0, Math.floor((x + view.scroll) / view.zoom));
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** Zooms by `factor`, keeping what's at `anchor` pixels where it is. */
export function zoomAround(view: Viewport, factor: number, anchor: number): Viewport {
  const zoom = clampZoom(view.zoom * factor);
  const frame = (anchor + view.scroll) / view.zoom;
  return { zoom, scroll: Math.max(0, frame * zoom - anchor) };
}

/** The zoom that shows `frames` in `width` pixels, with a little room at the end. */
export function fitZoom(frames: number, width: number): number {
  return clampZoom((width * 0.95) / Math.max(1, frames));
}

/** Ruler steps in seconds, smallest first; frame steps come before these. */
const SECOND_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
const FRAME_STEPS = [1, 2, 5, 10];

/**
 * The frames between labelled ticks (at least `spacing` pixels apart) and
 * between the small ticks in between.
 */
export function rulerSteps(
  zoom: number,
  rate: FrameRate,
  spacing = 90,
): { major: number; minor: number } {
  const perSecond = fps(rate);
  const steps = [
    ...FRAME_STEPS.filter((f) => f < perSecond),
    ...SECOND_STEPS.map((s) => Math.round(s * perSecond)),
  ];
  const major = steps.find((frames) => frames * zoom >= spacing) ?? steps[steps.length - 1] ?? 1;
  const minor = [...steps].reverse().find((f) => f < major && major % f === 0 && f * zoom >= 8);
  return { major, minor: minor ?? major };
}
