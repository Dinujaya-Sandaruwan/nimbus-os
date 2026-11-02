import { BoxGeometry, type BufferGeometry, type Color, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { GradientStrip } from './gradientStrip';
import { D, H, W } from './towerSpec';

/** Inset from the case's side to the strip's centre: the middle of the bezel's side rail. */
const INSET = 0.00525;
const WIDTH = 0.0055;
/** How far the strips' light spreads in across the front, in metres. */
const GLOW_REACH = 0.03;
/** How far the light fades out towards each end of a strip, in metres. */
const GLOW_TAPER = 0.05;
/** How far a strip's own LEDs dim towards each end, in metres, so it doesn't stop dead. */
const END_FADE = 0.03;
/** How bright that light is beside a strip, as a share of the strip. */
const GLOW_LEVEL = 0.32;
const BOTTOM = 0.014;
const TOP = H - 0.014;
/** Rows of vertices up each strip: enough for a smooth wave and fill edge. */
const ROWS = 40;
const GLOW_COLUMNS = 6;

/**
 * The soft light from both strips, so they read as LEDs and not as lines drawn
 * on the case. It lies on the front and stops at its edge: past that it would
 * hang in the air beside the case.
 */
function buildGlow(length: number): GradientStrip {
  const parts: BufferGeometry[] = [];
  const middle = W / 2 - INSET;
  const width = INSET + GLOW_REACH;
  for (const side of [-1, 1]) {
    const band = new PlaneGeometry(width, length, GLOW_COLUMNS, ROWS).toNonIndexed();
    band.translate(side * (W / 2 - width / 2), BOTTOM + length / 2, D / 2 + 0.0016);
    parts.push(band);
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return new GradientStrip(
    geometry,
    (_x, y) => (y - BOTTOM) / length,
    (x, y) => {
      const across = Math.max(0, 1 - Math.abs(Math.abs(x) - middle) / GLOW_REACH);
      const fromEnd = Math.min(y - BOTTOM, BOTTOM + length - y);
      return across * across * Math.min(fromEnd / GLOW_TAPER, 1);
    },
    true,
  );
}

/** The two strips up the front of the case, on the bezel's side rails, filling from the bottom. */
export class FrontStrips extends GradientStrip {
  readonly glow: GradientStrip;

  constructor() {
    const length = TOP - BOTTOM;
    const parts: BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const strip = new BoxGeometry(WIDTH, length, 0.0012, 1, ROWS, 1).toNonIndexed();
      strip.translate(side * (W / 2 - INSET), BOTTOM + length / 2, D / 2 + 0.0004);
      parts.push(strip);
    }
    const geometry = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    super(
      geometry,
      (_x, y) => (y - BOTTOM) / length,
      (_x, y) => Math.min(Math.min(y - BOTTOM, TOP - y) / END_FADE, 1),
    );
    this.glow = buildGlow(length);
  }

  override paint(
    fill: number,
    level: number,
    colourAt: (along: number, out: Color) => Color,
  ): void {
    super.paint(fill, level, colourAt);
    this.glow.paint(fill, level * GLOW_LEVEL, colourAt);
  }
}
