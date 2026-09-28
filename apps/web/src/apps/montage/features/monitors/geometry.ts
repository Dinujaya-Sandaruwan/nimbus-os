/** Sizing a monitor's picture: where it sits, and how much of it to render. */

/** Resolutions a monitor can play or pause at, as Premiere lists them. */
export const RESOLUTIONS: { label: string; value: number }[] = [
  { label: 'Full', value: 1 },
  { label: '1/2', value: 0.5 },
  { label: '1/4', value: 0.25 },
  { label: '1/8', value: 0.125 },
];

/** Magnifications besides Fit. */
export const ZOOMS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 4];

export function resolutionLabel(value: number): string {
  return RESOLUTIONS.find((r) => r.value === value)?.label ?? `${String(value * 100)}%`;
}

export function zoomLabel(zoom: 'fit' | number): string {
  return zoom === 'fit' ? 'Fit' : `${String(Math.round(zoom * 100))}%`;
}

/** Room left around a fitted picture, in CSS pixels. */
const PAD = 8;

/**
 * The picture's size on screen in CSS pixels: fitted inside the viewport,
 * or at `zoom` times its own size in device pixels.
 */
export function frameBox(
  viewport: { width: number; height: number },
  picture: { width: number; height: number },
  zoom: 'fit' | number,
  pixelRatio: number,
): { width: number; height: number } {
  if (zoom !== 'fit')
    return {
      width: (picture.width * zoom) / pixelRatio,
      height: (picture.height * zoom) / pixelRatio,
    };
  const width = Math.max(0, viewport.width - PAD * 2);
  const height = Math.max(0, viewport.height - PAD * 2);
  const fit = Math.min(width / picture.width, height / picture.height);
  return { width: Math.floor(picture.width * fit), height: Math.floor(picture.height * fit) };
}

/**
 * The scale to render at: the chosen resolution, but no finer than the
 * screen shows, rounded up to a step so decoded frames are shared.
 */
export function renderScale(resolution: number, shownWidth: number, width: number): number {
  const needed = shownWidth / width;
  const step = [...RESOLUTIONS].reverse().find((r) => r.value >= needed)?.value ?? 1;
  return Math.min(resolution, step);
}
