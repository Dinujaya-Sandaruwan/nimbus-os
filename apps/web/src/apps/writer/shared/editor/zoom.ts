import { ZOOM_MAX, ZOOM_MIN } from './store';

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
