/**
 * Colour adjustments: changes to each pixel's colour that don't depend on
 * its neighbours. The same settings drive Image ▸ Adjustments and
 * adjustment layers, so they are plain data.
 */
import { hslToRgbInto, luminance, rgbToHslInto, type RGB } from './color';
import { curveLut, IDENTITY_CURVE, type CurvePoint } from './curves';
import { gradientLut, reverseStops, twoColorStops, type GradientStop } from './gradient';
import type { Pixels } from './pixels';

export interface LevelsChannel {
  inputBlack: number;
  inputWhite: number;
  /** Midtone gamma, 0.1–9.99; above 1 brightens. */
  gamma: number;
  outputBlack: number;
  outputWhite: number;
}

export type Channel = 'rgb' | 'r' | 'g' | 'b';

export type Adjustment =
  | { kind: 'brightness-contrast'; brightness: number; contrast: number }
  | { kind: 'levels'; channels: Record<Channel, LevelsChannel> }
  | { kind: 'curves'; channels: Record<Channel, CurvePoint[]> }
  | { kind: 'exposure'; exposure: number; offset: number; gamma: number }
  | { kind: 'vibrance'; vibrance: number; saturation: number }
  | {
      kind: 'hue-saturation';
      hue: number;
      saturation: number;
      lightness: number;
      colorize: boolean;
    }
  | {
      kind: 'color-balance';
      /** Cyan–red, magenta–green and yellow–blue shifts, −100 to 100. */
      shadows: [number, number, number];
      midtones: [number, number, number];
      highlights: [number, number, number];
      preserveLuminosity: boolean;
    }
  | {
      kind: 'black-white';
      /** How bright each colour turns, in percent (−200 to 300). */
      reds: number;
      yellows: number;
      greens: number;
      cyans: number;
      blues: number;
      magentas: number;
      tint: boolean;
      tintHue: number;
      tintSaturation: number;
    }
  | { kind: 'photo-filter'; color: RGB; density: number; preserveLuminosity: boolean }
  | {
      kind: 'channel-mixer';
      /** Each output channel as [red, green, blue, constant] percentages. */
      red: [number, number, number, number];
      green: [number, number, number, number];
      blue: [number, number, number, number];
      monochrome: boolean;
    }
  | { kind: 'invert' }
  | { kind: 'posterize'; levels: number }
  | { kind: 'threshold'; level: number }
  | { kind: 'gradient-map'; stops: GradientStop[]; reverse: boolean }
  | { kind: 'desaturate' }
  | {
      kind: 'selective-color';
      /** Per colour range: cyan, magenta, yellow and black changes (−100–100). */
      ranges: Record<SelectiveRange, [number, number, number, number]>;
      relative: boolean;
    };

export type AdjustmentKind = Adjustment['kind'];

export type SelectiveRange =
  'reds' | 'yellows' | 'greens' | 'cyans' | 'blues' | 'magentas' | 'whites' | 'neutrals' | 'blacks';

export const SELECTIVE_RANGES: SelectiveRange[] = [
  'reds',
  'yellows',
  'greens',
  'cyans',
  'blues',
  'magentas',
  'whites',
  'neutrals',
  'blacks',
];

export const ADJUSTMENT_NAMES: Record<AdjustmentKind, string> = {
  'brightness-contrast': 'Brightness/Contrast',
  levels: 'Levels',
  curves: 'Curves',
  exposure: 'Exposure',
  vibrance: 'Vibrance',
  'hue-saturation': 'Hue/Saturation',
  'color-balance': 'Color Balance',
  'black-white': 'Black & White',
  'photo-filter': 'Photo Filter',
  'channel-mixer': 'Channel Mixer',
  invert: 'Invert',
  posterize: 'Posterize',
  threshold: 'Threshold',
  'gradient-map': 'Gradient Map',
  desaturate: 'Desaturate',
  'selective-color': 'Selective Color',
};

export const DEFAULT_LEVELS: LevelsChannel = {
  inputBlack: 0,
  inputWhite: 255,
  gamma: 1,
  outputBlack: 0,
  outputWhite: 255,
};

export function defaultAdjustment(kind: AdjustmentKind): Adjustment {
  switch (kind) {
    case 'brightness-contrast':
      return { kind, brightness: 0, contrast: 0 };
    case 'levels':
      return {
        kind,
        channels: {
          rgb: { ...DEFAULT_LEVELS },
          r: { ...DEFAULT_LEVELS },
          g: { ...DEFAULT_LEVELS },
          b: { ...DEFAULT_LEVELS },
        },
      };
    case 'curves':
      return {
        kind,
        channels: { rgb: IDENTITY_CURVE, r: IDENTITY_CURVE, g: IDENTITY_CURVE, b: IDENTITY_CURVE },
      };
    case 'exposure':
      return { kind, exposure: 0, offset: 0, gamma: 1 };
    case 'vibrance':
      return { kind, vibrance: 0, saturation: 0 };
    case 'hue-saturation':
      return { kind, hue: 0, saturation: 0, lightness: 0, colorize: false };
    case 'color-balance':
      return {
        kind,
        shadows: [0, 0, 0],
        midtones: [0, 0, 0],
        highlights: [0, 0, 0],
        preserveLuminosity: true,
      };
    case 'black-white':
      return {
        kind,
        reds: 40,
        yellows: 60,
        greens: 40,
        cyans: 60,
        blues: 20,
        magentas: 80,
        tint: false,
        tintHue: 42,
        tintSaturation: 20,
      };
    case 'photo-filter':
      return { kind, color: { r: 236, g: 138, b: 0 }, density: 25, preserveLuminosity: true };
    case 'channel-mixer':
      return {
        kind,
        red: [100, 0, 0, 0],
        green: [0, 100, 0, 0],
        blue: [0, 0, 100, 0],
        monochrome: false,
      };
    case 'invert':
      return { kind };
    case 'posterize':
      return { kind, levels: 4 };
    case 'threshold':
      return { kind, level: 128 };
    case 'gradient-map':
      return {
        kind,
        stops: twoColorStops({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }),
        reverse: false,
      };
    case 'desaturate':
      return { kind };
    case 'selective-color':
      return {
        kind,
        ranges: Object.fromEntries(SELECTIVE_RANGES.map((r) => [r, [0, 0, 0, 0]])) as Record<
          SelectiveRange,
          [number, number, number, number]
        >,
        relative: true,
      };
  }
}

/* ------------------------------------------------------------ tables */

function identityLut(): Uint8Array {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = i;
  return lut;
}

function tableFrom(fn: (v: number) => number): Uint8Array {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.max(0, Math.min(255, Math.round(fn(i))));
  return lut;
}

export function levelsLut(levels: LevelsChannel): Uint8Array {
  const { inputBlack, inputWhite, gamma, outputBlack, outputWhite } = levels;
  const range = Math.max(1, inputWhite - inputBlack);
  return tableFrom((v) => {
    const x = Math.min(1, Math.max(0, (v - inputBlack) / range));
    return outputBlack + Math.pow(x, 1 / gamma) * (outputWhite - outputBlack);
  });
}

function brightnessContrastLut(brightness: number, contrast: number): Uint8Array {
  // Brightness bends the curve (so whites and blacks hold) and contrast
  // steepens it around the middle.
  const exponent = Math.pow(2, -brightness / 100);
  const factor = contrast >= 0 ? 1 / Math.max(0.01, 1 - contrast / 101) : 1 + contrast / 100;
  return tableFrom((v) => {
    const x = Math.pow(v / 255, exponent);
    return ((x - 0.5) * factor + 0.5) * 255;
  });
}

function exposureLut(exposure: number, offset: number, gamma: number): Uint8Array {
  const gain = Math.pow(2, exposure);
  return tableFrom((v) => {
    const s = v / 255;
    const linear = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    const exposed = Math.max(0, linear * gain + offset);
    const corrected = Math.pow(exposed, 1 / Math.max(0.01, gamma));
    const out =
      corrected <= 0.0031308 ? corrected * 12.92 : 1.055 * Math.pow(corrected, 1 / 2.4) - 0.055;
    return out * 255;
  });
}

/** Per-channel tables for the adjustments that are one, or null. */
function channelTables(adjustment: Adjustment): [Uint8Array, Uint8Array, Uint8Array] | null {
  const compose = (channel: Uint8Array, master: Uint8Array) => {
    const out = new Uint8Array(256);
    for (let i = 0; i < 256; i++) out[i] = master[channel[i] ?? i] ?? 0;
    return out;
  };
  switch (adjustment.kind) {
    case 'brightness-contrast': {
      const lut = brightnessContrastLut(adjustment.brightness, adjustment.contrast);
      return [lut, lut, lut];
    }
    case 'levels': {
      const master = levelsLut(adjustment.channels.rgb);
      return [
        compose(levelsLut(adjustment.channels.r), master),
        compose(levelsLut(adjustment.channels.g), master),
        compose(levelsLut(adjustment.channels.b), master),
      ];
    }
    case 'curves': {
      const master = curveLut(adjustment.channels.rgb);
      return [
        compose(curveLut(adjustment.channels.r), master),
        compose(curveLut(adjustment.channels.g), master),
        compose(curveLut(adjustment.channels.b), master),
      ];
    }
    case 'exposure': {
      const lut = exposureLut(adjustment.exposure, adjustment.offset, adjustment.gamma);
      return [lut, lut, lut];
    }
    case 'invert': {
      const lut = tableFrom((v) => 255 - v);
      return [lut, lut, lut];
    }
    case 'posterize': {
      const n = Math.max(2, Math.min(255, Math.round(adjustment.levels)));
      const lut = tableFrom((v) => (Math.round((v / 255) * (n - 1)) / (n - 1)) * 255);
      return [lut, lut, lut];
    }
    default:
      return null;
  }
}

/* ------------------------------------------------------- per pixel */

/** Weights for shadows, midtones and highlights at lightness l (0–1), as GIMP does. */
function toneWeights(l: number): [number, number, number] {
  const a = 0.25;
  const b = 0.333;
  const scale = 0.7;
  const c = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const shadows = c((l - b) / -a + 0.5) * scale;
  const midtones = c((l - b) / a + 0.5) * c((l + b - 1) / -a + 0.5) * scale;
  const highlights = c((l + b - 1) / a + 0.5) * scale;
  return [shadows, midtones, highlights];
}

/** Weight of each selective colour range for a pixel. */
function selectiveWeights(r: number, g: number, b: number, out: Float32Array): void {
  out.fill(0);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const mid = r + g + b - max - min;
  // Colour ranges: how much of the strongest channel over the next, and
  // of the two strongest over the weakest.
  const primary = max - mid;
  const secondary = mid - min;
  if (primary > 0) out[r === max ? 0 : g === max ? 2 : 4] = primary / 255;
  if (secondary > 0) {
    const weakest = r === min ? 'r' : g === min ? 'g' : 'b';
    out[weakest === 'b' ? 1 : weakest === 'r' ? 3 : 5] = secondary / 255;
  }
  const l = (max + min) / 2 / 255;
  out[6] = Math.max(0, (l - 0.5) * 2) * (1 - (max - min) / 255); // whites
  out[7] = (1 - Math.abs(l - 0.5) * 2) * (1 - (max - min) / 255); // neutrals
  out[8] = Math.max(0, (0.5 - l) * 2) * (1 - (max - min) / 255); // blacks
}

/**
 * Applies an adjustment to every pixel, in place. Alpha is kept.
 */
export function applyAdjustment(pixels: Pixels, adjustment: Adjustment): Pixels {
  const { data } = pixels;
  const n = data.length;

  const tables = channelTables(adjustment);
  if (tables) {
    const [tr, tg, tb] = tables;
    for (let i = 0; i < n; i += 4) {
      data[i] = tr[data[i] ?? 0] ?? 0;
      data[i + 1] = tg[data[i + 1] ?? 0] ?? 0;
      data[i + 2] = tb[data[i + 2] ?? 0] ?? 0;
    }
    return pixels;
  }

  const hsl = { h: 0, s: 0, l: 0 };
  const rgb = { r: 0, g: 0, b: 0 };

  switch (adjustment.kind) {
    case 'hue-saturation': {
      const { hue, saturation, lightness, colorize } = adjustment;
      for (let i = 0; i < n; i += 4) {
        rgbToHslInto(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0, hsl);
        let { h, s, l } = hsl;
        if (colorize) {
          h = hue < 0 ? hue + 360 : hue;
          s = Math.max(0, saturation) / 100;
        } else {
          h += hue;
          s =
            saturation < 0
              ? s * (1 + saturation / 100)
              : Math.min(1, s * (1 + (saturation / 100) * 2));
        }
        l = lightness < 0 ? l * (1 + lightness / 100) : l + (1 - l) * (lightness / 100);
        hslToRgbInto(h, s, l, rgb);
        data[i] = rgb.r;
        data[i + 1] = rgb.g;
        data[i + 2] = rgb.b;
      }
      return pixels;
    }

    case 'vibrance': {
      const vibrance = adjustment.vibrance / 100;
      const saturation = adjustment.saturation / 100;
      for (let i = 0; i < n; i += 4) {
        let r = data[i] ?? 0;
        let g = data[i + 1] ?? 0;
        let b = data[i + 2] ?? 0;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max === 0 ? 0 : (max - min) / max;
        // Vibrance boosts dull colours most and leaves vivid ones alone.
        const amount = saturation + vibrance * (1 - sat) * (vibrance > 0 ? 1 : 0.5);
        const gray = luminance(r, g, b);
        r = gray + (r - gray) * (1 + amount);
        g = gray + (g - gray) * (1 + amount);
        b = gray + (b - gray) * (1 + amount);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
      return pixels;
    }

    case 'color-balance': {
      const { shadows, midtones, highlights, preserveLuminosity } = adjustment;
      for (let i = 0; i < n; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        rgbToHslInto(r, g, b, hsl);
        const [ws, wm, wh] = toneWeights(hsl.l);
        let nr = r + shadows[0] * ws + midtones[0] * wm + highlights[0] * wh;
        let ng = g + shadows[1] * ws + midtones[1] * wm + highlights[1] * wh;
        let nb = b + shadows[2] * ws + midtones[2] * wm + highlights[2] * wh;
        if (preserveLuminosity) {
          const l = hsl.l;
          rgbToHslInto(
            Math.max(0, Math.min(255, nr)),
            Math.max(0, Math.min(255, ng)),
            Math.max(0, Math.min(255, nb)),
            hsl,
          );
          hslToRgbInto(hsl.h, hsl.s, l, rgb);
          nr = rgb.r;
          ng = rgb.g;
          nb = rgb.b;
        }
        data[i] = nr;
        data[i + 1] = ng;
        data[i + 2] = nb;
      }
      return pixels;
    }

    case 'black-white': {
      const { reds, yellows, greens, cyans, blues, magentas, tint, tintHue, tintSaturation } =
        adjustment;
      for (let i = 0; i < n; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const mid = r + g + b - max - min;
        let gray = min;
        if (max > min) {
          // The strongest channel's colour, and the colour of the two strongest together.
          const primary = r === max ? reds : g === max ? greens : blues;
          const secondary = b === min ? yellows : r === min ? cyans : magentas;
          gray = min + ((mid - min) * secondary) / 100 + ((max - mid) * primary) / 100;
        }
        gray = Math.max(0, Math.min(255, gray));
        if (tint) {
          hslToRgbInto(tintHue, tintSaturation / 100, gray / 255, rgb);
          data[i] = rgb.r;
          data[i + 1] = rgb.g;
          data[i + 2] = rgb.b;
        } else {
          data[i] = data[i + 1] = data[i + 2] = gray;
        }
      }
      return pixels;
    }

    case 'photo-filter': {
      const { color, density, preserveLuminosity } = adjustment;
      const d = density / 100;
      for (let i = 0; i < n; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        // Like a coloured filter over the lens: multiply by the colour.
        let nr = r + ((r * color.r) / 255 - r) * d;
        let ng = g + ((g * color.g) / 255 - g) * d;
        let nb = b + ((b * color.b) / 255 - b) * d;
        if (preserveLuminosity) {
          const before = luminance(r, g, b);
          const after = luminance(nr, ng, nb);
          if (after > 0) {
            const k = before / after;
            nr *= k;
            ng *= k;
            nb *= k;
          }
        }
        data[i] = nr;
        data[i + 1] = ng;
        data[i + 2] = nb;
      }
      return pixels;
    }

    case 'channel-mixer': {
      const { red, green, blue, monochrome } = adjustment;
      const mix = (row: [number, number, number, number], r: number, g: number, b: number) =>
        (r * row[0] + g * row[1] + b * row[2]) / 100 + (row[3] * 255) / 100;
      for (let i = 0; i < n; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        if (monochrome) {
          data[i] = data[i + 1] = data[i + 2] = mix(red, r, g, b);
        } else {
          data[i] = mix(red, r, g, b);
          data[i + 1] = mix(green, r, g, b);
          data[i + 2] = mix(blue, r, g, b);
        }
      }
      return pixels;
    }

    case 'threshold': {
      const { level } = adjustment;
      for (let i = 0; i < n; i += 4) {
        const v = luminance(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0) >= level ? 255 : 0;
        data[i] = data[i + 1] = data[i + 2] = v;
      }
      return pixels;
    }

    case 'gradient-map': {
      const lut = gradientLut(
        adjustment.reverse ? reverseStops(adjustment.stops) : adjustment.stops,
      );
      for (let i = 0; i < n; i += 4) {
        const v = Math.round(luminance(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)) * 4;
        data[i] = lut[v] ?? 0;
        data[i + 1] = lut[v + 1] ?? 0;
        data[i + 2] = lut[v + 2] ?? 0;
      }
      return pixels;
    }

    case 'desaturate': {
      for (let i = 0; i < n; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        data[i] = data[i + 1] = data[i + 2] = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
      }
      return pixels;
    }

    case 'selective-color': {
      const weights = new Float32Array(9);
      const ranges = SELECTIVE_RANGES.map((r) => adjustment.ranges[r]);
      for (let i = 0; i < n; i += 4) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        selectiveWeights(r, g, b, weights);
        // Work in CMY (as ink amounts), where the adjustments are defined.
        // Relative changes scale the ink already there; absolute ones add to it.
        const c = 255 - r;
        const m = 255 - g;
        const y = 255 - b;
        const k = 255 - Math.max(r, g, b);
        const change = (ink: number, amount: number) =>
          adjustment.relative ? (ink * amount) / 100 : (255 * amount) / 100;
        let dc = 0;
        let dm = 0;
        let dy = 0;
        for (let j = 0; j < 9; j++) {
          const w = weights[j] ?? 0;
          const range = ranges[j];
          if (!w || !range) continue;
          const [rc, rm, ry, rk] = range;
          const black = change(k, rk);
          dc += w * (change(c, rc) + black);
          dm += w * (change(m, rm) + black);
          dy += w * (change(y, ry) + black);
        }
        data[i] = r - dc;
        data[i + 1] = g - dm;
        data[i + 2] = b - dy;
      }
      return pixels;
    }

    default:
      return pixels;
  }
}

/** Whether the adjustment would change nothing, e.g. all sliders at zero. */
export function isNeutral(adjustment: Adjustment): boolean {
  const tables = channelTables(adjustment);
  if (tables) {
    const identity = identityLut();
    return tables.every((t) => t.every((v, i) => v === identity[i]));
  }
  switch (adjustment.kind) {
    case 'hue-saturation':
      return (
        !adjustment.colorize &&
        adjustment.hue === 0 &&
        adjustment.saturation === 0 &&
        adjustment.lightness === 0
      );
    case 'vibrance':
      return adjustment.vibrance === 0 && adjustment.saturation === 0;
    case 'color-balance':
      return [...adjustment.shadows, ...adjustment.midtones, ...adjustment.highlights].every(
        (v) => v === 0,
      );
    case 'photo-filter':
      return adjustment.density === 0;
    case 'channel-mixer':
      return (
        !adjustment.monochrome &&
        [adjustment.red, adjustment.green, adjustment.blue].every((row, i) =>
          row.every((v, j) => v === (i === j ? 100 : 0)),
        )
      );
    case 'selective-color':
      return Object.values(adjustment.ranges).every((r) => r.every((v) => v === 0));
    default:
      return false;
  }
}
