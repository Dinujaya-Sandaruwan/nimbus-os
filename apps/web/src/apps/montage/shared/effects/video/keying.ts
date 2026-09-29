/** Premiere's Keying folder: effects that make parts of the picture transparent. */
import type { EffectDef } from '../types';
import { bool, num, str, vec } from '../types';
import { colorShader, rgb } from './glsl';

const percent = { kind: 'number', min: 0, max: 100, hardMin: 0, hardMax: 100, unit: '%' } as const;

const YCBCR = /* glsl */ `
vec2 chroma(vec3 c) {
  return vec2(-0.1146 * c.r - 0.3854 * c.g + 0.5 * c.b, 0.5 * c.r - 0.4542 * c.g - 0.0458 * c.b);
}`;

/**
 * Ultra Key: pixels near the key colour's hue go transparent. Tolerance
 * widens the range, Pedestal lifts dark noise out of the matte, Choke and
 * Soften tidy its edge, and spill suppression takes the key colour's cast
 * off what's left.
 */
const ULTRA_KEY = colorShader(
  `${YCBCR}
   uniform vec3 u_key; uniform float u_tolerance; uniform float u_pedestal; uniform float u_soften;
   uniform float u_choke; uniform float u_spill; uniform int i_output; uniform int i_dominant;`,
  `vec2 keyChroma = chroma(u_key);
   float keyStrength = max(length(keyChroma), 0.0001);
   vec2 pixelChroma = chroma(c);
   // Chroma distance from the key, 0 on it and about 1 for greys.
   float d = distance(pixelChroma, keyChroma) / keyStrength;
   float radius = u_tolerance * 0.9;
   float matte = smoothstep(radius, radius + u_soften + 0.05, d);
   matte = clamp((matte - u_pedestal) / max(1.0 - u_pedestal, 0.0001), 0.0, 1.0);
   matte = clamp((matte - u_choke) / max(1.0 - u_choke, 0.0001), 0.0, 1.0);
   // Spill: pull the key's strongest channel down to the others.
   float others = i_dominant == 0 ? max(c.g, c.b) : i_dominant == 1 ? max(c.r, c.b) : max(c.r, c.g);
   float channel = i_dominant == 0 ? c.r : i_dominant == 1 ? c.g : c.b;
   float spill = max(0.0, channel - others) * u_spill;
   if (i_dominant == 0) c.r -= spill;
   else if (i_dominant == 1) c.g -= spill;
   else c.b -= spill;
   if (i_output == 1) { c = vec3(matte * a); a = 1.0; }
   else if (i_output == 2) { a = 1.0; }
   else a *= matte;`,
);

const COLOR_KEY = colorShader(
  'uniform vec3 u_key; uniform float u_tolerance; uniform float u_thin; uniform float u_feather;',
  `float d = distance(c, u_key) / 1.732;
   a *= smoothstep(u_tolerance + u_thin, u_tolerance + u_thin + u_feather + 0.001, d);`,
);

const LUMA_KEY = colorShader(
  'uniform float u_threshold; uniform float u_cutoff;',
  `float y = luma(c);
   a *= smoothstep(u_cutoff, max(u_threshold, u_cutoff + 0.001), y);`,
);

const ALPHA_ADJUST = colorShader(
  'uniform float u_opacity; uniform bool u_ignore; uniform bool u_invert; uniform bool u_maskOnly;',
  `if (u_ignore) a = 1.0;
   if (u_invert) a = 1.0 - a;
   a *= u_opacity;
   if (u_maskOnly) { c = vec3(1.0); }`,
);

/** Which of red, green and blue a key colour leans to, for spill suppression. */
function dominant(color: readonly number[]): number {
  const [r = 0, g = 0, b = 0] = color;
  if (g >= r && g >= b) return 1;
  return b >= r ? 2 : 0;
}

export const KEYING_EFFECTS: EffectDef[] = [
  {
    type: 'ultra-key',
    name: 'Ultra Key',
    category: 'video',
    group: 'Keying',
    params: [
      {
        key: 'output',
        name: 'Output',
        kind: 'choice',
        default: 'composite',
        options: [
          { value: 'composite', label: 'Composite' },
          { value: 'alpha', label: 'Alpha Channel' },
          { value: 'color', label: 'Color Channel' },
        ],
      },
      { key: 'color', name: 'Key Color', kind: 'color', default: [0, 1, 0] },
      { key: 'tolerance', name: 'Tolerance', default: 50, ...percent },
      { key: 'pedestal', name: 'Pedestal', default: 10, ...percent },
      { key: 'choke', name: 'Choke', default: 0, ...percent },
      { key: 'soften', name: 'Soften', default: 10, ...percent },
      { key: 'spill', name: 'Spill Suppression', default: 50, ...percent },
    ],
    render: (fx, input, v) => {
      const key = vec(v, 'color', [0, 1, 0]);
      return fx.run(ULTRA_KEY, [input], {
        u_key: rgb(key),
        u_tolerance: num(v, 'tolerance', 50) / 100,
        u_pedestal: num(v, 'pedestal', 10) / 100,
        u_choke: num(v, 'choke') / 100,
        u_soften: num(v, 'soften', 10) / 100,
        u_spill: num(v, 'spill', 50) / 100,
        i_output: ['composite', 'alpha', 'color'].indexOf(str(v, 'output', 'composite')),
        i_dominant: dominant(key),
      });
    },
  },
  {
    type: 'color-key',
    name: 'Color Key',
    category: 'video',
    group: 'Keying',
    params: [
      { key: 'color', name: 'Key Color', kind: 'color', default: [0, 0, 1] },
      {
        key: 'tolerance',
        name: 'Color Tolerance',
        kind: 'number',
        default: 0,
        min: 0,
        max: 255,
        hardMin: 0,
        hardMax: 255,
      },
      {
        key: 'thin',
        name: 'Edge Thin',
        kind: 'number',
        default: 0,
        min: -5,
        max: 5,
        hardMin: -5,
        hardMax: 5,
      },
      {
        key: 'feather',
        name: 'Edge Feather',
        kind: 'number',
        default: 0,
        min: 0,
        max: 50,
        hardMin: 0,
      },
    ],
    render: (fx, input, v) =>
      fx.run(COLOR_KEY, [input], {
        u_key: rgb(vec(v, 'color', [0, 0, 1])),
        u_tolerance: num(v, 'tolerance') / 255,
        u_thin: num(v, 'thin') / 100,
        u_feather: num(v, 'feather') / 100,
      }),
  },
  {
    type: 'luma-key',
    name: 'Luma Key',
    category: 'video',
    group: 'Keying',
    params: [
      { key: 'threshold', name: 'Threshold', default: 100, ...percent },
      { key: 'cutoff', name: 'Cutoff', default: 0, ...percent },
    ],
    render: (fx, input, v) =>
      fx.run(LUMA_KEY, [input], {
        u_threshold: num(v, 'threshold', 100) / 100,
        u_cutoff: num(v, 'cutoff') / 100,
      }),
  },
  {
    type: 'alpha-adjust',
    name: 'Alpha Adjust',
    category: 'video',
    group: 'Keying',
    params: [
      { key: 'opacity', name: 'Opacity', default: 100, ...percent },
      { key: 'ignoreAlpha', name: 'Ignore Alpha', kind: 'boolean', default: false },
      { key: 'invertAlpha', name: 'Invert Alpha', kind: 'boolean', default: false },
      { key: 'maskOnly', name: 'Mask Only', kind: 'boolean', default: false },
    ],
    render: (fx, input, v) =>
      fx.run(ALPHA_ADJUST, [input], {
        u_opacity: num(v, 'opacity', 100) / 100,
        u_ignore: bool(v, 'ignoreAlpha'),
        u_invert: bool(v, 'invertAlpha'),
        u_maskOnly: bool(v, 'maskOnly'),
      }),
  },
  {
    // Keys the clip by another track's picture, which only the frame's renderer has.
    type: 'track-matte-key',
    name: 'Track Matte Key',
    category: 'video',
    group: 'Keying',
    stage: 'layer',
    params: [
      {
        key: 'matte',
        name: 'Matte',
        kind: 'choice',
        default: '',
        options: [{ value: '', label: 'None' }],
        tracks: 'video',
      },
      {
        key: 'composite',
        name: 'Composite Using',
        kind: 'choice',
        default: 'alpha',
        options: [
          { value: 'alpha', label: 'Matte Alpha' },
          { value: 'luma', label: 'Matte Luma' },
        ],
      },
      { key: 'reverse', name: 'Reverse', kind: 'boolean', default: false },
    ],
    // The cut itself happens once the matte track is drawn (render/matte).
    render: (_fx, input) => input,
  },
];
