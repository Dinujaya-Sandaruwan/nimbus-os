/**
 * The Navigator's geometry: the part of the image the viewport shows,
 * centring the view on an image point, and the zoom slider's scale.
 */
import type { Rect } from '../../engine/pixels';
import { MAX_ZOOM, MIN_ZOOM, toImage, type Size, type View } from '../../state/view';

/** The image area the viewport shows, clipped to the image. */
export function visibleRect(view: View, viewport: Size, image: Size): Rect {
  const a = toImage(view, { x: 0, y: 0 });
  const b = toImage(view, { x: viewport.width, y: viewport.height });
  const x = Math.max(0, a.x);
  const y = Math.max(0, a.y);
  return {
    x,
    y,
    width: Math.max(0, Math.min(image.width, b.x) - x),
    height: Math.max(0, Math.min(image.height, b.y) - y),
  };
}

/** The view moved so image point (x, y) sits in the viewport's middle. */
export const centreOn = (view: View, viewport: Size, x: number, y: number): View => ({
  ...view,
  x: Math.round(viewport.width / 2 - x * view.zoom),
  y: Math.round(viewport.height / 2 - y * view.zoom),
});

/** The zoom slider runs over powers of two, so each doubling is one step. */
export const ZOOM_SLIDER = { min: Math.log2(MIN_ZOOM), max: Math.log2(MAX_ZOOM) };
export const zoomToSlider = (zoom: number): number => Math.log2(zoom);
export const sliderToZoom = (value: number): number => 2 ** value;
