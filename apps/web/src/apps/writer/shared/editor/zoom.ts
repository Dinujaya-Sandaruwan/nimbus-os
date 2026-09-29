import { ZOOM_MAX, ZOOM_MIN, type ZoomFit } from './store';

/**
 * Word's zoom slider is in two halves: 10% to 100% on the left and 100% to
 * 500% on the right, with 100% in the middle.
 */

export const clampZoom = (zoom: number): number =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(zoom * 100) / 100));

/** Slider position from 0 to 1 for a zoom. */
export function zoomToSlider(zoom: number): number {
  const z = clampZoom(zoom);
  if (z <= 1) return ((z - ZOOM_MIN) / (1 - ZOOM_MIN)) * 0.5;
  return 0.5 + ((z - 1) / (ZOOM_MAX - 1)) * 0.5;
}

/** Zoom for a slider position, snapping to 100% near the middle. */
export function sliderToZoom(position: number): number {
  const p = Math.min(1, Math.max(0, position));
  if (Math.abs(p - 0.5) < 0.015) return 1;
  if (p <= 0.5) return clampZoom(ZOOM_MIN + (p / 0.5) * (1 - ZOOM_MIN));
  return clampZoom(1 + ((p - 0.5) / 0.5) * (ZOOM_MAX - 1));
}

/** The next multiple of 10% in a direction, as the slider's − and + do. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  const tenths = Math.round(zoom * 1000) / 100;
  const next = direction > 0 ? Math.floor(tenths) + 1 : Math.ceil(tenths) - 1;
  return clampZoom(next / 10);
}

/** Pixel wheel deltas at least this large are a mouse wheel's notches. */
const NOTCH = 50;

/**
 * The zoom after Ctrl+wheel: a mouse wheel steps by 10% as Word does, and a
 * trackpad pinch, which arrives as many small Ctrl+wheel deltas in pixels,
 * scales smoothly. Deltas in lines or pages only ever come from a wheel.
 */
export function wheelZoom(zoom: number, deltaY: number, deltaMode = 0): number {
  if (deltaY === 0) return zoom;
  if (deltaMode !== 0 || Math.abs(deltaY) >= NOTCH) return stepZoom(zoom, deltaY < 0 ? 1 : -1);
  return clampZoom(zoom * Math.exp(-deltaY * 0.01));
}

export interface Size {
  width: number;
  height: number;
}

/**
 * The zoom that fits a sheet, with the room about it, into the window: its
 * width, or the whole of it. Rounded down, so it never quite overflows.
 */
export function fitZoom(fit: ZoomFit, room: Size, sheet: Size): number {
  const across = room.width / sheet.width;
  const zoom = fit === 'width' ? across : Math.min(across, room.height / sheet.height);
  return clampZoom(Math.floor(zoom * 100) / 100);
}
