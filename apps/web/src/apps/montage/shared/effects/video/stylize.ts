/** Premiere's Stylize and Noise & Grain folders. */
import type { EffectDef } from '../types';
import { bool, num } from '../types';
import { colorShader, shader } from './glsl';

const percent = { kind: 'number', min: 0, max: 100, hardMin: 0, hardMax: 100, unit: '%' } as const;

const NOISE = colorShader(
  'uniform float u_amount; uniform bool u_color; uniform bool u_clip; uniform float u_seed;',
  `vec2 p = floor(pixel());
   vec3 n = u_color
     ? vec3(hash(p + u_seed), hash(p + u_seed + 17.0), hash(p + u_seed + 31.0))
     : vec3(hash(p + u_seed));
   c += (n - 0.5) * u_amount;
   if (!u_clip) c = fract(c + 1.0);`,
);

const MOSAIC = shader(
  'uniform vec2 u_blocks; uniform bool u_sharp;',
  `vec2 cell = floor(v_uv * u_blocks);
   if (u_sharp) {
     outColor = texture(u_input, (cell + 0.5) / u_blocks);
     return;
   }
   // The average of a 4 × 4 grid of samples across the block.
   vec4 sum = vec4(0.0);
   for (int y = 0; y < 4; y++)
     for (int x = 0; x < 4; x++)
       sum += texture(u_input, (cell + (vec2(x, y) + 0.5) / 4.0) / u_blocks);
   outColor = sum / 16.0;`,
);

const POSTERIZE = colorShader(
  'uniform float u_levels;',
  'c = floor(c * u_levels) / (u_levels - 1.0);',
);

const THRESHOLD = colorShader('uniform float u_level;', 'c = vec3(step(u_level, luma(c)));');

const SOLARIZE = colorShader(
  'uniform float u_threshold;',
  'c = mix(c, 1.0 - c, step(u_threshold, c));',
);

const FIND_EDGES = shader(
  'uniform bool u_invert; uniform float u_blend;',
  `vec2 p = pixel();
   float tl = luma(straight(at(p + vec2(-1.0, -1.0))));
   float t = luma(straight(at(p + vec2(0.0, -1.0))));
   float tr = luma(straight(at(p + vec2(1.0, -1.0))));
   float l = luma(straight(at(p + vec2(-1.0, 0.0))));
   float r = luma(straight(at(p + vec2(1.0, 0.0))));
   float bl = luma(straight(at(p + vec2(-1.0, 1.0))));
   float b = luma(straight(at(p + vec2(0.0, 1.0))));
   float br = luma(straight(at(p + vec2(1.0, 1.0))));
   float gx = tr + 2.0 * r + br - tl - 2.0 * l - bl;
   float gy = bl + 2.0 * b + br - tl - 2.0 * t - tr;
   float edge = clamp(length(vec2(gx, gy)), 0.0, 1.0);
   vec3 shown = u_invert ? vec3(edge) : vec3(1.0 - edge);
   vec4 src = at(p);
   outColor = premul(mix(shown, straight(src), u_blend), src.a);`,
);

const EMBOSS = shader(
  'uniform vec2 u_dir; uniform float u_contrast; uniform float u_blend;',
  `vec2 p = pixel();
   vec4 src = at(p);
   float relief = luma(straight(at(p + u_dir))) - luma(straight(at(p - u_dir)));
   vec3 grey = vec3(0.5 + relief * u_contrast);
   outColor = premul(mix(grey, straight(src), u_blend), src.a);`,
);

const REPLICATE = shader(
  'uniform float u_count;',
  'outColor = texture(u_input, fract(v_uv * u_count));',
);

export const STYLIZE_EFFECTS: EffectDef[] = [
  {
    type: 'noise',
    name: 'Noise',
    category: 'video',
    group: 'Noise & Grain',
    params: [
      { key: 'amount', name: 'Amount of Noise', default: 0, ...percent },
      { key: 'color', name: 'Use Color Noise', kind: 'boolean', default: true },
      { key: 'clipping', name: 'Clip Result Values', kind: 'boolean', default: true },
    ],
    render: (fx, input, v) =>
      num(v, 'amount') === 0
        ? input
        : fx.run(NOISE, [input], {
            u_amount: num(v, 'amount') / 100,
            u_color: bool(v, 'color'),
            u_clip: bool(v, 'clipping'),
            // A new grain each frame.
            u_seed: (fx.frame % 997) * 1.37,
          }),
  },
  {
    type: 'mosaic',
    name: 'Mosaic',
    category: 'video',
    group: 'Stylize',
    params: [
      {
        key: 'horizontal',
        name: 'Horizontal Blocks',
        kind: 'number',
        default: 10,
        min: 1,
        max: 200,
        hardMin: 1,
        hardMax: 4000,
        step: 1,
      },
      {
        key: 'vertical',
        name: 'Vertical Blocks',
        kind: 'number',
        default: 10,
        min: 1,
        max: 200,
        hardMin: 1,
        hardMax: 4000,
        step: 1,
      },
      { key: 'sharp', name: 'Sharp Colors', kind: 'boolean', default: false },
    ],
    render: (fx, input, v) =>
      fx.run(MOSAIC, [input], {
        u_blocks: [
          Math.max(1, Math.round(num(v, 'horizontal', 10))),
          Math.max(1, Math.round(num(v, 'vertical', 10))),
        ],
        u_sharp: bool(v, 'sharp'),
      }),
  },
  {
    type: 'posterize',
    name: 'Posterize',
    category: 'video',
    group: 'Stylize',
    params: [
      {
        key: 'level',
        name: 'Level',
        kind: 'number',
        default: 7,
        min: 2,
        max: 32,
        hardMin: 2,
        hardMax: 255,
        step: 1,
      },
    ],
    render: (fx, input, v) =>
      fx.run(POSTERIZE, [input], { u_levels: Math.max(2, Math.round(num(v, 'level', 7))) }),
  },
  {
    type: 'threshold',
    name: 'Threshold',
    category: 'video',
    group: 'Stylize',
    params: [
      {
        key: 'level',
        name: 'Level',
        kind: 'number',
        default: 128,
        min: 0,
        max: 255,
        hardMin: 0,
        hardMax: 255,
        step: 1,
      },
    ],
    render: (fx, input, v) => fx.run(THRESHOLD, [input], { u_level: num(v, 'level', 128) / 255 }),
  },
  {
    type: 'solarize',
    name: 'Solarize',
    category: 'video',
    group: 'Stylize',
    params: [{ key: 'threshold', name: 'Threshold', default: 50, ...percent }],
    render: (fx, input, v) =>
      fx.run(SOLARIZE, [input], { u_threshold: num(v, 'threshold', 50) / 100 }),
  },
  {
    type: 'find-edges',
    name: 'Find Edges',
    category: 'video',
    group: 'Stylize',
    params: [
      { key: 'invert', name: 'Invert', kind: 'boolean', default: false },
      { key: 'blend', name: 'Blend With Original', default: 0, ...percent },
    ],
    render: (fx, input, v) =>
      fx.run(FIND_EDGES, [input], { u_invert: bool(v, 'invert'), u_blend: num(v, 'blend') / 100 }),
  },
  {
    type: 'emboss',
    name: 'Emboss',
    category: 'video',
    group: 'Stylize',
    params: [
      { key: 'direction', name: 'Direction', kind: 'angle', default: 45 },
      {
        key: 'relief',
        name: 'Relief',
        kind: 'number',
        default: 1.5,
        min: 1,
        max: 10,
        hardMin: 0,
        step: 0.1,
      },
      {
        key: 'contrast',
        name: 'Contrast',
        kind: 'number',
        default: 100,
        min: 0,
        max: 500,
        hardMin: 0,
      },
      { key: 'blend', name: 'Blend With Original', default: 0, ...percent },
    ],
    render: (fx, input, v) => {
      const angle = (num(v, 'direction', 45) * Math.PI) / 180;
      const relief = num(v, 'relief', 1.5) * fx.scale;
      return fx.run(EMBOSS, [input], {
        u_dir: [Math.cos(angle) * relief, -Math.sin(angle) * relief],
        u_contrast: num(v, 'contrast', 100) / 100,
        u_blend: num(v, 'blend') / 100,
      });
    },
  },
  {
    type: 'replicate',
    name: 'Replicate',
    category: 'video',
    group: 'Stylize',
    params: [
      {
        key: 'count',
        name: 'Count',
        kind: 'number',
        default: 2,
        min: 2,
        max: 16,
        hardMin: 2,
        hardMax: 16,
        step: 1,
        animatable: false,
      },
    ],
    render: (fx, input, v) =>
      fx.run(REPLICATE, [input], { u_count: Math.round(num(v, 'count', 2)) }),
  },
];
