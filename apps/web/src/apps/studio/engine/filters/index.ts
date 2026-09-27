/**
 * Every filter the Filter menu offers, with the parameters its dialog
 * shows. `apply` never changes its input.
 */
import type { RGB } from '../color';
import { clonePixels, type Pixels } from '../pixels';
import { boxBlur, gaussianBlur, motionBlur, radialBlur, tiltShift } from './blur';
import {
  lensDistortion,
  pinch,
  polarCoordinates,
  ripple,
  spherize,
  twirl,
  wave,
  zigzag,
} from './distort';
import { addNoise, median, reduceNoise } from './noise';
import { grain, lensFlare, renderClouds, vignette } from './render';
import { clarity, highPass, shadowsHighlights, sharpen, unsharpMask } from './sharpen';
import {
  colorHalftone,
  emboss,
  findEdges,
  glowingEdges,
  mosaic,
  oilPaint,
  solarize,
  wind,
} from './stylize';

export type FilterParam =
  | {
      kind: 'range';
      key: string;
      label: string;
      min: number;
      max: number;
      step?: number;
      default: number;
      unit?: string;
    }
  | {
      kind: 'choice';
      key: string;
      label: string;
      options: { value: string; label: string }[];
      default: string;
    }
  | { kind: 'toggle'; key: string; label: string; default: boolean };

export type FilterValues = Record<string, number | string | boolean>;

export interface FilterContext {
  foreground: RGB;
  background: RGB;
  /** Varies random filters between runs, but keeps a preview and its result the same. */
  seed: number;
}

export type FilterGroup =
  'Blur' | 'Sharpen' | 'Noise' | 'Stylize' | 'Pixelate' | 'Distort' | 'Render' | 'Other';

export const FILTER_GROUPS: FilterGroup[] = [
  'Blur',
  'Sharpen',
  'Noise',
  'Stylize',
  'Pixelate',
  'Distort',
  'Render',
  'Other',
];

export interface FilterDefinition {
  id: string;
  name: string;
  group: FilterGroup;
  params: FilterParam[];
  apply: (pixels: Pixels, values: FilterValues, context: FilterContext) => Pixels;
  /** Large radii make some filters slow; the dialog previews those at a smaller size. */
  slow?: boolean;
}

const num = (values: FilterValues, key: string): number => {
  const v = values[key];
  return typeof v === 'number' ? v : Number(v) || 0;
};
const bool = (values: FilterValues, key: string): boolean => values[key] === true;
const str = (values: FilterValues, key: string): string => String(values[key] ?? '');

const range = (
  key: string,
  label: string,
  min: number,
  max: number,
  value: number,
  extra: { step?: number; unit?: string } = {},
): FilterParam => ({ kind: 'range', key, label, min, max, default: value, ...extra });

const angle = (value = 0): FilterParam => range('angle', 'Angle', -180, 180, value, { unit: '°' });

export const FILTERS: FilterDefinition[] = [
  {
    id: 'gaussian-blur',
    name: 'Gaussian Blur',
    group: 'Blur',
    params: [range('radius', 'Radius', 0.1, 250, 4, { step: 0.1, unit: 'px' })],
    apply: (p, v) => gaussianBlur(p, num(v, 'radius')),
  },
  {
    id: 'box-blur',
    name: 'Box Blur',
    group: 'Blur',
    params: [range('radius', 'Radius', 1, 250, 5, { unit: 'px' })],
    apply: (p, v) => boxBlur(p, num(v, 'radius')),
  },
  {
    id: 'motion-blur',
    name: 'Motion Blur',
    group: 'Blur',
    slow: true,
    params: [angle(), range('distance', 'Distance', 1, 200, 20, { unit: 'px' })],
    apply: (p, v) => motionBlur(p, num(v, 'angle'), num(v, 'distance')),
  },
  {
    id: 'radial-blur',
    name: 'Radial Blur',
    group: 'Blur',
    slow: true,
    params: [
      {
        kind: 'choice',
        key: 'mode',
        label: 'Method',
        options: [
          { value: 'spin', label: 'Spin' },
          { value: 'zoom', label: 'Zoom' },
        ],
        default: 'spin',
      },
      range('amount', 'Amount', 1, 100, 10),
    ],
    apply: (p, v) => radialBlur(p, str(v, 'mode') === 'zoom' ? 'zoom' : 'spin', num(v, 'amount')),
  },
  {
    id: 'tilt-shift',
    name: 'Tilt-Shift',
    group: 'Blur',
    params: [
      range('radius', 'Blur', 1, 60, 12, { unit: 'px' }),
      range('center', 'Focus position', 0, 100, 50, { unit: '%' }),
      range('band', 'Focus width', 0, 100, 20, { unit: '%' }),
      range('falloff', 'Transition', 1, 100, 25, { unit: '%' }),
    ],
    apply: (p, v) =>
      tiltShift(
        p,
        num(v, 'radius'),
        num(v, 'center') / 100,
        num(v, 'band') / 100,
        num(v, 'falloff') / 100,
      ),
  },
  {
    id: 'sharpen',
    name: 'Sharpen',
    group: 'Sharpen',
    params: [],
    apply: (p) => sharpen(p),
  },
  {
    id: 'sharpen-more',
    name: 'Sharpen More',
    group: 'Sharpen',
    params: [],
    apply: (p) => sharpen(p, true),
  },
  {
    id: 'unsharp-mask',
    name: 'Unsharp Mask',
    group: 'Sharpen',
    params: [
      range('amount', 'Amount', 1, 500, 100, { unit: '%' }),
      range('radius', 'Radius', 0.1, 100, 1.5, { step: 0.1, unit: 'px' }),
      range('threshold', 'Threshold', 0, 255, 0, { unit: 'levels' }),
    ],
    apply: (p, v) => unsharpMask(p, num(v, 'amount') / 100, num(v, 'radius'), num(v, 'threshold')),
  },
  {
    id: 'clarity',
    name: 'Clarity',
    group: 'Sharpen',
    params: [range('amount', 'Amount', 0, 200, 50, { unit: '%' })],
    apply: (p, v) => clarity(p, num(v, 'amount')),
  },
  {
    id: 'add-noise',
    name: 'Add Noise',
    group: 'Noise',
    params: [
      range('amount', 'Amount', 1, 255, 25),
      {
        kind: 'choice',
        key: 'distribution',
        label: 'Distribution',
        options: [
          { value: 'uniform', label: 'Uniform' },
          { value: 'gaussian', label: 'Gaussian' },
        ],
        default: 'gaussian',
      },
      { kind: 'toggle', key: 'mono', label: 'Monochromatic', default: false },
    ],
    apply: (p, v, c) =>
      addNoise(p, num(v, 'amount'), str(v, 'distribution') === 'gaussian', bool(v, 'mono'), c.seed),
  },
  {
    id: 'median',
    name: 'Median',
    group: 'Noise',
    slow: true,
    params: [range('radius', 'Radius', 1, 20, 2, { unit: 'px' })],
    apply: (p, v) => median(p, num(v, 'radius')),
  },
  {
    id: 'reduce-noise',
    name: 'Reduce Noise',
    group: 'Noise',
    slow: true,
    params: [
      range('strength', 'Strength', 1, 60, 15),
      range('radius', 'Radius', 1, 6, 2, { unit: 'px' }),
    ],
    apply: (p, v) => reduceNoise(p, num(v, 'strength'), num(v, 'radius')),
  },
  {
    id: 'grain',
    name: 'Film Grain',
    group: 'Noise',
    params: [range('amount', 'Amount', 1, 100, 30), range('size', 'Size', 1, 6, 1, { unit: 'px' })],
    apply: (p, v, c) => grain(p, num(v, 'amount'), num(v, 'size'), c.seed),
  },
  {
    id: 'emboss',
    name: 'Emboss',
    group: 'Stylize',
    params: [
      angle(135),
      range('height', 'Height', 1, 10, 2, { unit: 'px' }),
      range('amount', 'Amount', 1, 500, 100, { unit: '%' }),
    ],
    apply: (p, v) => emboss(p, num(v, 'angle'), num(v, 'height'), num(v, 'amount')),
  },
  {
    id: 'find-edges',
    name: 'Find Edges',
    group: 'Stylize',
    params: [],
    apply: (p) => findEdges(p),
  },
  {
    id: 'glowing-edges',
    name: 'Glowing Edges',
    group: 'Stylize',
    params: [range('brightness', 'Brightness', 10, 400, 150, { unit: '%' })],
    apply: (p, v) => glowingEdges(p, num(v, 'brightness')),
  },
  {
    id: 'solarize',
    name: 'Solarize',
    group: 'Stylize',
    params: [],
    apply: (p) => solarize(p),
  },
  {
    id: 'oil-paint',
    name: 'Oil Paint',
    group: 'Stylize',
    slow: true,
    params: [
      range('radius', 'Brush size', 1, 10, 3, { unit: 'px' }),
      range('levels', 'Detail', 4, 64, 20),
    ],
    apply: (p, v) => oilPaint(p, num(v, 'radius'), num(v, 'levels')),
  },
  {
    id: 'wind',
    name: 'Wind',
    group: 'Stylize',
    params: [
      range('strength', 'Strength', 1, 100, 20, { unit: 'px' }),
      {
        kind: 'choice',
        key: 'from',
        label: 'Direction',
        options: [
          { value: 'left', label: 'From the left' },
          { value: 'right', label: 'From the right' },
        ],
        default: 'right',
      },
    ],
    apply: (p, v) => wind(p, num(v, 'strength'), str(v, 'from') === 'left'),
  },
  {
    id: 'mosaic',
    name: 'Mosaic',
    group: 'Pixelate',
    params: [range('size', 'Cell size', 2, 200, 12, { unit: 'px' })],
    apply: (p, v) => mosaic(p, num(v, 'size')),
  },
  {
    id: 'color-halftone',
    name: 'Color Halftone',
    group: 'Pixelate',
    params: [range('size', 'Dot size', 3, 60, 8, { unit: 'px' }), angle(45)],
    apply: (p, v) => colorHalftone(p, num(v, 'size'), num(v, 'angle')),
  },
  {
    id: 'twirl',
    name: 'Twirl',
    group: 'Distort',
    params: [range('angle', 'Angle', -999, 999, 90, { unit: '°' })],
    apply: (p, v) => twirl(p, num(v, 'angle')),
  },
  {
    id: 'pinch',
    name: 'Pinch',
    group: 'Distort',
    params: [range('amount', 'Amount', -100, 100, 50, { unit: '%' })],
    apply: (p, v) => pinch(p, num(v, 'amount')),
  },
  {
    id: 'spherize',
    name: 'Spherize',
    group: 'Distort',
    params: [range('amount', 'Amount', -100, 100, 100, { unit: '%' })],
    apply: (p, v) => spherize(p, num(v, 'amount')),
  },
  {
    id: 'ripple',
    name: 'Ripple',
    group: 'Distort',
    params: [
      range('amount', 'Amount', 0, 50, 5, { unit: 'px' }),
      range('size', 'Wavelength', 4, 200, 30, { unit: 'px' }),
    ],
    apply: (p, v) => ripple(p, num(v, 'amount'), num(v, 'size')),
  },
  {
    id: 'wave',
    name: 'Wave',
    group: 'Distort',
    params: [
      range('amplitude', 'Amplitude', 0, 100, 10, { unit: 'px' }),
      range('wavelength', 'Wavelength', 4, 400, 80, { unit: 'px' }),
      range('phase', 'Phase', 0, 360, 0, { unit: '°' }),
    ],
    apply: (p, v) => wave(p, num(v, 'amplitude'), num(v, 'wavelength'), num(v, 'phase')),
  },
  {
    id: 'zigzag',
    name: 'ZigZag',
    group: 'Distort',
    params: [
      range('amount', 'Amount', -100, 100, 40, { unit: '%' }),
      range('ridges', 'Ridges', 1, 20, 5),
    ],
    apply: (p, v) => zigzag(p, num(v, 'amount'), num(v, 'ridges')),
  },
  {
    id: 'polar',
    name: 'Polar Coordinates',
    group: 'Distort',
    params: [
      {
        kind: 'choice',
        key: 'direction',
        label: 'Convert',
        options: [
          { value: 'polar', label: 'Rectangular to Polar' },
          { value: 'rect', label: 'Polar to Rectangular' },
        ],
        default: 'polar',
      },
    ],
    apply: (p, v) => polarCoordinates(p, str(v, 'direction') !== 'rect'),
  },
  {
    id: 'lens-distortion',
    name: 'Lens Correction',
    group: 'Distort',
    params: [range('amount', 'Distortion', -100, 100, 20, { unit: '%' })],
    apply: (p, v) => lensDistortion(p, num(v, 'amount')),
  },
  {
    id: 'clouds',
    name: 'Clouds',
    group: 'Render',
    params: [
      range('scale', 'Scale', 8, 1024, 160, { unit: 'px' }),
      range('detail', 'Detail', 1, 10, 6),
    ],
    apply: (p, v, c) => {
      const clouds = renderClouds(p.width, p.height, c.foreground, c.background, {
        scale: num(v, 'scale'),
        detail: num(v, 'detail'),
        seed: c.seed,
      });
      // Clouds fill the layer but keep its transparency.
      for (let i = 3; i < clouds.data.length; i += 4) clouds.data[i] = p.data[i] ?? 0;
      return clouds;
    },
  },
  {
    id: 'vignette',
    name: 'Vignette',
    group: 'Render',
    params: [
      range('amount', 'Amount', -100, 100, -50),
      range('midpoint', 'Midpoint', 0, 100, 50),
      range('feather', 'Feather', 1, 100, 50),
      range('roundness', 'Roundness', 0, 100, 60),
    ],
    apply: (p, v) =>
      vignette(p, num(v, 'amount'), num(v, 'midpoint'), num(v, 'feather'), num(v, 'roundness')),
  },
  {
    id: 'lens-flare',
    name: 'Lens Flare',
    group: 'Render',
    params: [
      range('x', 'Horizontal', 0, 100, 30, { unit: '%' }),
      range('y', 'Vertical', 0, 100, 30, { unit: '%' }),
      range('brightness', 'Brightness', 10, 300, 100, { unit: '%' }),
    ],
    apply: (p, v) =>
      lensFlare(
        p,
        (num(v, 'x') / 100) * p.width,
        (num(v, 'y') / 100) * p.height,
        num(v, 'brightness'),
      ),
  },
  {
    id: 'high-pass',
    name: 'High Pass',
    group: 'Other',
    params: [range('radius', 'Radius', 0.1, 250, 10, { step: 0.1, unit: 'px' })],
    apply: (p, v) => highPass(p, num(v, 'radius')),
  },
  {
    id: 'shadows-highlights',
    name: 'Shadows/Highlights',
    group: 'Other',
    params: [
      range('shadows', 'Shadows', 0, 100, 35, { unit: '%' }),
      range('highlights', 'Highlights', 0, 100, 0, { unit: '%' }),
      range('radius', 'Radius', 1, 200, 30, { unit: 'px' }),
    ],
    apply: (p, v) =>
      shadowsHighlights(p, num(v, 'shadows'), num(v, 'highlights'), num(v, 'radius')),
  },
];

export function findFilter(id: string): FilterDefinition | undefined {
  return FILTERS.find((filter) => filter.id === id);
}

export function defaultFilterValues(filter: FilterDefinition): FilterValues {
  return Object.fromEntries(filter.params.map((param) => [param.key, param.default]));
}

/** Runs a filter, returning a copy of the input when it doesn't exist. */
export function runFilter(
  id: string,
  pixels: Pixels,
  values: FilterValues,
  context: FilterContext,
): Pixels {
  const filter = findFilter(id);
  return filter ? filter.apply(pixels, values, context) : clonePixels(pixels);
}
