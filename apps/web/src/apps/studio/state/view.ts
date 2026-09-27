/**
 * The view onto the canvas: how far it is zoomed and where the image's
 * top-left corner sits in the viewport, in screen pixels.
 */
import type { Point } from '../engine/pixels';

export interface View {
  zoom: number;
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export const MIN_ZOOM = 1 / 64;
export const MAX_ZOOM = 64;

/** The zoom levels the zoom commands step through, as Photoshop's. */
export const ZOOM_STEPS = [
  1 / 64,
  1 / 48,
  1 / 32,
  1 / 24,
  1 / 16,
  1 / 12,
  1 / 8,
  1 / 6,
  1 / 4,
  1 / 3,
  1 / 2,
  2 / 3,
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  12,
  16,
  24,
  32,
  48,
  64,
];

/** Room kept around the image when fitting it on screen. */
const FIT_MARGIN = 24;

export const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** The image centred at the largest zoom that shows all of it (at most 100%). */
export function fitView(image: Size, viewport: Size, fill = false): View {
  const sx = (viewport.width - FIT_MARGIN * 2) / image.width;
  const sy = (viewport.height - FIT_MARGIN * 2) / image.height;
  const zoom = clampZoom(fill ? Math.min(sx, sy) : Math.min(1, sx, sy));
  return centred(image, viewport, zoom);
}

export function centred(image: Size, viewport: Size, zoom: number): View {
  return {
    zoom,
    x: Math.round((viewport.width - image.width * zoom) / 2),
    y: Math.round((viewport.height - image.height * zoom) / 2),
  };
}

/** Zooms keeping `anchor` (a viewport point) over the same image point. */
export function zoomAt(view: View, zoom: number, anchor: Point): View {
  const next = clampZoom(zoom);
  const k = next / view.zoom;
  return {
    zoom: next,
    x: anchor.x - (anchor.x - view.x) * k,
    y: anchor.y - (anchor.y - view.y) * k,
  };
}

/** The next zoom step in or out from `zoom`. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  if (direction > 0) return ZOOM_STEPS.find((step) => step > zoom * 1.001) ?? MAX_ZOOM;
  return [...ZOOM_STEPS].reverse().find((step) => step < zoom / 1.001) ?? MIN_ZOOM;
}

export const toImage = (view: View, point: Point): Point => ({
  x: (point.x - view.x) / view.zoom,
  y: (point.y - view.y) / view.zoom,
});

export const toScreen = (view: View, point: Point): Point => ({
  x: point.x * view.zoom + view.x,
  y: point.y * view.zoom + view.y,
});

export function formatZoom(zoom: number): string {
  const percent = zoom * 100;
  if (percent >= 10) return `${Math.round(percent)}%`;
  return `${percent.toFixed(percent >= 1 ? 1 : 2)}%`;
}
