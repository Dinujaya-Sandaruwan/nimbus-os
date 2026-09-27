/**
 * Layer styles. Each effect is drawn from the layer's shape (its alpha)
 * into a separate piece that is blended with its own mode: shadows and
 * glows beneath the layer, overlays, inner effects and strokes above it.
 */
import type { BlendMode } from './blend';
import type { RGB } from './color';
import { renderGradient, type GradientShape, type GradientStop } from './gradient';
import { createMask, type Mask } from './mask';
import { contractMask, expandMask, featherMask } from './mask-ops';
import { createPixels, type Pixels } from './pixels';

interface EffectBase {
  enabled: boolean;
  mode: BlendMode;
  /** 0–1. */
  opacity: number;
}

export interface ShadowEffect extends EffectBase {
  color: RGB;
  /** Degrees; the light comes from this direction. */
  angle: number;
  distance: number;
  /** 0–100: how much of the size hardens the edge instead of softening it. */
  spread: number;
  size: number;
}

export interface GlowEffect extends EffectBase {
  color: RGB;
  spread: number;
  size: number;
}

export interface StrokeEffect extends EffectBase {
  color: RGB;
  size: number;
  position: 'outside' | 'inside' | 'center';
}

export interface ColorOverlayEffect extends EffectBase {
  color: RGB;
}

export interface GradientOverlayEffect extends EffectBase {
  stops: GradientStop[];
  shape: GradientShape;
  angle: number;
  reverse: boolean;
}

export interface BevelEffect extends EffectBase {
  style: 'inner' | 'emboss';
  depth: number;
  size: number;
  soften: number;
  angle: number;
  altitude: number;
  direction: 'up' | 'down';
  highlight: RGB;
  highlightOpacity: number;
  shadow: RGB;
  shadowOpacity: number;
}

export interface LayerEffects {
  dropShadow?: ShadowEffect;
  innerShadow?: ShadowEffect;
  outerGlow?: GlowEffect;
  innerGlow?: GlowEffect;
  bevel?: BevelEffect;
  colorOverlay?: ColorOverlayEffect;
  gradientOverlay?: GradientOverlayEffect;
  stroke?: StrokeEffect;
}

export type EffectKey = keyof LayerEffects;

export const EFFECT_NAMES: Record<EffectKey, string> = {
  bevel: 'Bevel & Emboss',
  stroke: 'Stroke',
  innerShadow: 'Inner Shadow',
  innerGlow: 'Inner Glow',
  colorOverlay: 'Color Overlay',
  gradientOverlay: 'Gradient Overlay',
  outerGlow: 'Outer Glow',
  dropShadow: 'Drop Shadow',
};

export const EFFECT_ORDER = Object.keys(EFFECT_NAMES) as EffectKey[];

export function defaultEffect<K extends EffectKey>(key: K): NonNullable<LayerEffects[K]> {
  const black = { r: 0, g: 0, b: 0 };
  const white = { r: 255, g: 255, b: 255 };
  const defaults: Required<LayerEffects> = {
    dropShadow: {
      enabled: true,
      mode: 'multiply',
      opacity: 0.75,
      color: black,
      angle: 120,
      distance: 6,
      spread: 0,
      size: 8,
    },
    innerShadow: {
      enabled: true,
      mode: 'multiply',
      opacity: 0.75,
      color: black,
      angle: 120,
      distance: 5,
      spread: 0,
      size: 6,
    },
    outerGlow: {
      enabled: true,
      mode: 'screen',
      opacity: 0.75,
      color: { r: 255, g: 255, b: 190 },
      spread: 0,
      size: 12,
    },
    innerGlow: {
      enabled: true,
      mode: 'screen',
      opacity: 0.75,
      color: { r: 255, g: 255, b: 190 },
      spread: 0,
      size: 8,
    },
    bevel: {
      enabled: true,
      mode: 'normal',
      opacity: 1,
      style: 'inner',
      depth: 100,
      size: 6,
      soften: 0,
      angle: 120,
      altitude: 30,
      direction: 'up',
      highlight: white,
      highlightOpacity: 0.75,
      shadow: black,
      shadowOpacity: 0.75,
    },
    colorOverlay: { enabled: true, mode: 'normal', opacity: 1, color: { r: 230, g: 40, b: 40 } },
    gradientOverlay: {
      enabled: true,
      mode: 'normal',
      opacity: 1,
      stops: [
        { offset: 0, color: black, alpha: 1 },
        { offset: 1, color: white, alpha: 1 },
      ],
      shape: 'linear',
      angle: 90,
      reverse: false,
    },
    stroke: {
      enabled: true,
      mode: 'normal',
      opacity: 1,
      color: black,
      size: 3,
      position: 'outside',
    },
  };
  return defaults[key];
}

export function hasEffects(effects: LayerEffects): boolean {
  return EFFECT_ORDER.some((key) => effects[key]?.enabled);
}

/** How far effects reach beyond the layer's content. */
export function effectsMargin(effects: LayerEffects): number {
  let margin = 0;
  const { dropShadow, outerGlow, stroke, bevel } = effects;
  if (dropShadow?.enabled) margin = Math.max(margin, dropShadow.distance + dropShadow.size * 1.5);
  if (outerGlow?.enabled) margin = Math.max(margin, outerGlow.size * 1.5);
  if (stroke?.enabled && stroke.position !== 'inside') margin = Math.max(margin, stroke.size);
  if (bevel?.enabled && bevel.style === 'emboss') margin = Math.max(margin, bevel.size);
  return Math.ceil(margin) + 1;
}

export interface EffectPiece {
  pixels: Pixels;
  mode: BlendMode;
  opacity: number;
}

export interface StyledLayer {
  /** Pieces drawn under the layer's content. */
  below: EffectPiece[];
  /** Pieces drawn over it, not scaled by the layer's fill. */
  above: EffectPiece[];
}

/** Colour everywhere, with the mask as its alpha. */
function tint(mask: Mask, color: RGB): Pixels {
  const out = createPixels(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) {
    const a = mask.data[i] ?? 0;
    if (!a) continue;
    out.data[i * 4] = color.r;
    out.data[i * 4 + 1] = color.g;
    out.data[i * 4 + 2] = color.b;
    out.data[i * 4 + 3] = a;
  }
  return out;
}

function shift(mask: Mask, dx: number, dy: number): Mask {
  const out = createMask(mask.width, mask.height);
  const ox = Math.round(dx);
  const oy = Math.round(dy);
  for (let y = 0; y < mask.height; y++) {
    const sy = y - oy;
    if (sy < 0 || sy >= mask.height) continue;
    for (let x = 0; x < mask.width; x++) {
      const sx = x - ox;
      if (sx < 0 || sx >= mask.width) continue;
      out.data[y * mask.width + x] = mask.data[sy * mask.width + sx] ?? 0;
    }
  }
  return out;
}

function multiply(a: Mask, b: Mask): Mask {
  const out = createMask(a.width, a.height);
  for (let i = 0; i < out.data.length; i++) {
    out.data[i] = Math.round(((a.data[i] ?? 0) * (b.data[i] ?? 0)) / 255);
  }
  return out;
}

function subtract(a: Mask, b: Mask): Mask {
  const out = createMask(a.width, a.height);
  for (let i = 0; i < out.data.length; i++) {
    out.data[i] = Math.max(0, (a.data[i] ?? 0) - (b.data[i] ?? 0));
  }
  return out;
}

function inverse(mask: Mask): Mask {
  const out = createMask(mask.width, mask.height);
  for (let i = 0; i < out.data.length; i++) out.data[i] = 255 - (mask.data[i] ?? 0);
  return out;
}

/** Spread hardens part of the size by growing the shape; the rest is blur. */
function soften(mask: Mask, size: number, spread: number): Mask {
  const grow = (size * spread) / 100;
  const grown = grow > 0 ? expandMask(mask, grow) : mask;
  return featherMask(grown, Math.max(0, size - grow));
}

function offset(angle: number, distance: number): [number, number] {
  const radians = (angle * Math.PI) / 180;
  // The light comes from `angle`, so shadows fall the other way.
  return [-Math.cos(radians) * distance, Math.sin(radians) * distance];
}

function bevelPieces(alpha: Mask, effect: BevelEffect): EffectPiece[] {
  const { width, height } = alpha;
  const height0 = featherMask(alpha, Math.max(1, effect.size));
  const radians = (effect.angle * Math.PI) / 180;
  const elevation = (effect.altitude * Math.PI) / 180;
  const lx = Math.cos(radians) * Math.cos(elevation);
  const ly = -Math.sin(radians) * Math.cos(elevation);
  const lz = Math.sin(elevation);
  const depth = (effect.depth / 100) * (effect.direction === 'up' ? 1 : -1) * 4;
  const light = createMask(width, height);
  const dark = createMask(width, height);
  const at = (x: number, y: number): number =>
    (height0.data[
      Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))
    ] ?? 0) / 255;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const nx = (at(x - 1, y) - at(x + 1, y)) * depth;
      const ny = (at(x, y - 1) - at(x, y + 1)) * depth;
      const length = Math.hypot(nx, ny, 1);
      // Lit this much more (or less) than a flat surface would be.
      const shade = (nx * lx + ny * ly + lz) / length - lz;
      const within = effect.style === 'inner' ? (alpha.data[i] ?? 0) / 255 : 1;
      if (shade > 0) light.data[i] = Math.round(Math.min(1, shade * 3) * within * 255);
      else dark.data[i] = Math.round(Math.min(1, -shade * 3) * within * 255);
    }
  }
  const smooth = (m: Mask): Mask => (effect.soften > 0 ? featherMask(m, effect.soften) : m);
  return [
    {
      pixels: tint(smooth(light), effect.highlight),
      mode: 'screen',
      opacity: effect.highlightOpacity,
    },
    { pixels: tint(smooth(dark), effect.shadow), mode: 'multiply', opacity: effect.shadowOpacity },
  ];
}

/**
 * Draws a layer's effects. `alpha` is the layer's shape (after its mask),
 * already padded by `effectsMargin`; every piece has the same size.
 */
export function renderEffects(alpha: Mask, effects: LayerEffects): StyledLayer {
  const below: EffectPiece[] = [];
  const above: EffectPiece[] = [];
  const { dropShadow, outerGlow, innerShadow, innerGlow, colorOverlay, gradientOverlay, stroke } =
    effects;

  if (dropShadow?.enabled) {
    const [dx, dy] = offset(dropShadow.angle, dropShadow.distance);
    const shadow = soften(shift(alpha, dx, dy), dropShadow.size, dropShadow.spread);
    below.push({
      pixels: tint(shadow, dropShadow.color),
      mode: dropShadow.mode,
      opacity: dropShadow.opacity,
    });
  }
  if (outerGlow?.enabled) {
    const glow = soften(alpha, outerGlow.size, outerGlow.spread);
    below.push({
      pixels: tint(glow, outerGlow.color),
      mode: outerGlow.mode,
      opacity: outerGlow.opacity,
    });
  }
  if (colorOverlay?.enabled) {
    above.push({
      pixels: tint(alpha, colorOverlay.color),
      mode: colorOverlay.mode,
      opacity: colorOverlay.opacity,
    });
  }
  if (gradientOverlay?.enabled) {
    const { width, height } = alpha;
    const radians = (gradientOverlay.angle * Math.PI) / 180;
    const reach = (Math.abs(Math.cos(radians)) * width + Math.abs(Math.sin(radians)) * height) / 2;
    const cx = width / 2;
    const cy = height / 2;
    const dx = Math.cos(radians) * reach;
    const dy = -Math.sin(radians) * reach;
    const radial = gradientOverlay.shape !== 'linear' && gradientOverlay.shape !== 'reflected';
    const pixels = renderGradient(width, height, {
      shape: gradientOverlay.shape,
      start: radial ? { x: cx, y: cy } : { x: cx - dx, y: cy - dy },
      end: { x: cx + dx, y: cy + dy },
      stops: gradientOverlay.stops,
      reverse: gradientOverlay.reverse,
      dither: true,
    });
    for (let i = 0; i < alpha.data.length; i++) {
      pixels.data[i * 4 + 3] = Math.round(
        ((pixels.data[i * 4 + 3] ?? 0) * (alpha.data[i] ?? 0)) / 255,
      );
    }
    above.push({ pixels, mode: gradientOverlay.mode, opacity: gradientOverlay.opacity });
  }
  if (innerGlow?.enabled) {
    const glow = multiply(soften(inverse(alpha), innerGlow.size, innerGlow.spread), alpha);
    above.push({
      pixels: tint(glow, innerGlow.color),
      mode: innerGlow.mode,
      opacity: innerGlow.opacity,
    });
  }
  if (innerShadow?.enabled) {
    const [dx, dy] = offset(innerShadow.angle, innerShadow.distance);
    const outside = soften(shift(inverse(alpha), dx, dy), innerShadow.size, innerShadow.spread);
    above.push({
      pixels: tint(multiply(outside, alpha), innerShadow.color),
      mode: innerShadow.mode,
      opacity: innerShadow.opacity,
    });
  }
  const { bevel } = effects;
  if (bevel?.enabled) {
    // An emboss reaches outside the shape too, which drawing above allows.
    for (const piece of bevelPieces(alpha, bevel)) {
      above.push({ ...piece, opacity: piece.opacity * bevel.opacity });
    }
  }
  if (stroke?.enabled) {
    const size = Math.max(1, stroke.size);
    const ring =
      stroke.position === 'outside'
        ? subtract(expandMask(alpha, size), alpha)
        : stroke.position === 'inside'
          ? subtract(alpha, contractMask(alpha, size))
          : subtract(expandMask(alpha, size / 2), contractMask(alpha, size / 2));
    above.push({ pixels: tint(ring, stroke.color), mode: stroke.mode, opacity: stroke.opacity });
  }
  return { below, above };
}
