/**
 * What the Color panel's sliders show: each channel's track as a CSS
 * gradient from its lowest to its highest value, with the others held.
 */
import { hsvToRgb, toCss, type HSV, type RGB } from '../../engine/color';

export type ColorMode = 'rgb' | 'hsb' | 'gray';

const ramp = (from: RGB, to: RGB) => `linear-gradient(to right, ${toCss(from)}, ${toCss(to)})`;

export function rgbTrack(color: RGB, channel: keyof RGB): string {
  return ramp({ ...color, [channel]: 0 }, { ...color, [channel]: 255 });
}

export function hsbTrack(hsv: HSV, channel: keyof HSV): string {
  if (channel === 'h') {
    const stops = [0, 60, 120, 180, 240, 300, 360].map((h) =>
      toCss(hsvToRgb({ h: h % 360, s: hsv.s, v: hsv.v })),
    );
    return `linear-gradient(to right, ${stops.join(', ')})`;
  }
  return ramp(hsvToRgb({ ...hsv, [channel]: 0 }), hsvToRgb({ ...hsv, [channel]: 1 }));
}

/** Grey as ink: 0% is white, 100% black. */
export const grayToRgb = (k: number): RGB => {
  const v = Math.round(255 * (1 - k / 100));
  return { r: v, g: v, b: v };
};

export const GRAY_TRACK = 'linear-gradient(to right, #fff, #000)';

/**
 * The colour at a point on the spectrum ramp: hues left to right, white
 * blending in at the top and black at the bottom.
 */
export function spectrumAt(fx: number, fy: number): HSV {
  const h = Math.min(359.99, Math.max(0, fx) * 360);
  return fy < 0.5 ? { h, s: fy * 2, v: 1 } : { h, s: 1, v: Math.max(0, 1 - (fy - 0.5) * 2) };
}
