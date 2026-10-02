import { ZOOM_MAX, ZOOM_MIN } from '../../shared/store/store';

/**
 * The zoom slider's scale, as Excel's: 100% sits in the middle, with 10%
 * to 100% on the left half and 100% to 400% on the right.
 */
export const SLIDER_STEPS = 100;

/** Where `zoom` sits on the slider, 0 to SLIDER_STEPS. */
export function sliderAt(zoom: number): number {
  const half = SLIDER_STEPS / 2;
  return zoom <= 100
    ? ((zoom - ZOOM_MIN) / (100 - ZOOM_MIN)) * half
    : half + ((zoom - 100) / (ZOOM_MAX - 100)) * half;
}

/** The zoom at a slider position, snapping to 100% near the middle. */
export function zoomAt(position: number): number {
  const half = SLIDER_STEPS / 2;
  if (Math.abs(position - half) < 1.5) return 100;
  const zoom =
    position <= half
      ? ZOOM_MIN + (position / half) * (100 - ZOOM_MIN)
      : 100 + ((position - half) / half) * (ZOOM_MAX - 100);
  return Math.round(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom)));
}

/** The zoom the − and + buttons step to: the next multiple of 10 down or up. */
export function zoomStep(zoom: number, by: 1 | -1): number {
  const next = by > 0 ? Math.floor(zoom / 10) * 10 + 10 : Math.ceil(zoom / 10) * 10 - 10;
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
}
