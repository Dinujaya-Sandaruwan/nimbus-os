/** Premiere's Distort folder: effects that bend the picture. Points are in the clip's pixels. */
import type { EffectDef } from '../types';
import { bool, num, str, vec } from '../types';
import { shader } from './glsl';

const centre = (c: { width: number; height: number }) => [c.width / 2, c.height / 2];

const LENS = shader(
  'uniform float u_curvature; uniform vec2 u_offset; uniform bool u_fill;',
  `vec2 q = (v_uv - 0.5 - u_offset) * 2.0;
   float r2 = dot(q, q);
   vec2 d = q * (1.0 - u_curvature * 0.5 * r2) / (1.0 - max(u_curvature, 0.0) * 0.5);
   vec2 uv = d * 0.5 + 0.5 + u_offset;
   bool past = any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)));
   outColor = past ? (u_fill ? vec4(0.0) : texture(u_input, clamp(uv, 0.0, 1.0))) : texture(u_input, uv);`,
);

const TWIRL = shader(
  'uniform vec2 u_center; uniform float u_angle; uniform float u_radius;',
  `vec2 p = pixel() - u_center;
   float r = length(p);
   float t = clamp(1.0 - r / max(u_radius, 0.001), 0.0, 1.0);
   float a = -u_angle * t * t;
   vec2 q = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
   outColor = at(q + u_center);`,
);

const SPHERIZE = shader(
  'uniform vec2 u_center; uniform float u_radius; uniform float u_amount;',
  `vec2 p = pixel() - u_center;
   float r = length(p) / max(u_radius, 0.001);
   if (r >= 1.0) { outColor = at(p + u_center); return; }
   float bulged = mix(r, asin(r) / 1.5708, u_amount);
   outColor = at(p * (r > 0.0 ? bulged / r : 1.0) + u_center);`,
);

const WAVE = shader(
  'uniform int i_shape; uniform float u_height; uniform float u_width; uniform vec2 u_dir; uniform float u_phase; uniform int i_pin;',
  `vec2 p = pixel();
   // The waves travel across the direction they push in.
   vec2 across = vec2(-u_dir.y, u_dir.x);
   float t = dot(p, across) / max(u_width, 1.0) + u_phase;
   float w;
   float f = fract(t);
   if (i_shape == 1) w = f < 0.5 ? 1.0 : -1.0;
   else if (i_shape == 2) w = 1.0 - 4.0 * abs(f - 0.5);
   else if (i_shape == 3) w = f * 2.0 - 1.0;
   else if (i_shape == 4) w = hash(vec2(floor(t), 3.1)) * 2.0 - 1.0;
   else w = sin(t * 6.28318);
   float pin = 1.0;
   if (i_pin == 1) pin = min(min(p.x, u_size.x - p.x), min(p.y, u_size.y - p.y)) / (0.1 * min(u_size.x, u_size.y));
   outColor = at(p - u_dir * w * u_height * clamp(pin, 0.0, 1.0));`,
);

const OFFSET = shader(
  'uniform vec2 u_shift; uniform float u_blend;',
  `vec4 moved = texture(u_input, fract(v_uv - u_shift / u_size));
   outColor = mix(moved, texture(u_input, v_uv), u_blend);`,
);

const WAVES = ['sine', 'square', 'triangle', 'sawtooth', 'noise'];

export const DISTORT_EFFECTS: EffectDef[] = [
  {
    type: 'lens-distortion',
    name: 'Lens Distortion',
    category: 'video',
    group: 'Distort',
    params: [
      {
        key: 'curvature',
        name: 'Curvature',
        kind: 'number',
        default: 0,
        min: -100,
        max: 100,
        hardMin: -100,
        hardMax: 100,
      },
      {
        key: 'vertical',
        name: 'Vertical Decentering',
        kind: 'number',
        default: 0,
        min: -100,
        max: 100,
        hardMin: -100,
        hardMax: 100,
      },
      {
        key: 'horizontal',
        name: 'Horizontal Decentering',
        kind: 'number',
        default: 0,
        min: -100,
        max: 100,
        hardMin: -100,
        hardMax: 100,
      },
      { key: 'fillAlpha', name: 'Fill Alpha', kind: 'boolean', default: true },
    ],
    render: (fx, input, v) =>
      num(v, 'curvature') === 0
        ? input
        : fx.run(LENS, [input], {
            u_curvature: num(v, 'curvature') / 100,
            u_offset: [num(v, 'horizontal') / 400, num(v, 'vertical') / 400],
            u_fill: bool(v, 'fillAlpha'),
          }),
  },
  {
    type: 'twirl',
    name: 'Twirl',
    category: 'video',
    group: 'Distort',
    params: [
      { key: 'angle', name: 'Angle', kind: 'angle', default: 0 },
      {
        key: 'radius',
        name: 'Twirl Radius',
        kind: 'number',
        default: 50,
        min: 0,
        max: 100,
        hardMin: 0,
        hardMax: 100,
      },
      { key: 'center', name: 'Twirl Center', kind: 'point', default: centre },
    ],
    render: (fx, input, v) => {
      const [x = 0, y = 0] = vec(v, 'center', [fx.width / fx.scale / 2, fx.height / fx.scale / 2]);
      return fx.run(TWIRL, [input], {
        u_center: [x * fx.scale, y * fx.scale],
        u_angle: (num(v, 'angle') * Math.PI) / 180,
        u_radius: (num(v, 'radius', 50) / 100) * Math.min(fx.width, fx.height),
      });
    },
  },
  {
    type: 'spherize',
    name: 'Spherize',
    category: 'video',
    group: 'Distort',
    params: [
      { key: 'radius', name: 'Radius', kind: 'number', default: 0, min: 0, max: 2500, hardMin: 0 },
      { key: 'center', name: 'Center of Sphere', kind: 'point', default: centre },
    ],
    render: (fx, input, v) => {
      const [x = 0, y = 0] = vec(v, 'center', [fx.width / fx.scale / 2, fx.height / fx.scale / 2]);
      if (num(v, 'radius') <= 0) return input;
      return fx.run(SPHERIZE, [input], {
        u_center: [x * fx.scale, y * fx.scale],
        u_radius: num(v, 'radius') * fx.scale,
        u_amount: 1,
      });
    },
  },
  {
    type: 'wave-warp',
    name: 'Wave Warp',
    category: 'video',
    group: 'Distort',
    params: [
      {
        key: 'shape',
        name: 'Wave Type',
        kind: 'choice',
        default: 'sine',
        options: WAVES.map((w) => ({ value: w, label: w.charAt(0).toUpperCase() + w.slice(1) })),
      },
      { key: 'height', name: 'Wave Height', kind: 'number', default: 10, min: -100, max: 100 },
      {
        key: 'width',
        name: 'Wave Width',
        kind: 'number',
        default: 40,
        min: 1,
        max: 1000,
        hardMin: 1,
      },
      { key: 'direction', name: 'Direction', kind: 'angle', default: 90 },
      {
        key: 'speed',
        name: 'Wave Speed',
        kind: 'number',
        default: 1,
        min: -10,
        max: 10,
        step: 0.1,
      },
      {
        key: 'pinning',
        name: 'Pinning',
        kind: 'choice',
        default: 'none',
        options: [
          { value: 'none', label: 'None' },
          { value: 'edges', label: 'All Edges' },
        ],
      },
      { key: 'phase', name: 'Phase', kind: 'angle', default: 0 },
    ],
    render: (fx, input, v) => {
      const angle = (num(v, 'direction', 90) * Math.PI) / 180;
      return fx.run(WAVE, [input], {
        i_shape: Math.max(0, WAVES.indexOf(str(v, 'shape', 'sine'))),
        u_height: num(v, 'height', 10) * fx.scale,
        u_width: num(v, 'width', 40) * fx.scale,
        // 90° pushes sideways, so the waves run down the picture.
        u_dir: [Math.sin(angle), -Math.cos(angle)],
        u_phase: num(v, 'phase') / 360 + num(v, 'speed', 1) * fx.time,
        i_pin: str(v, 'pinning', 'none') === 'edges' ? 1 : 0,
      });
    },
  },
  {
    type: 'offset',
    name: 'Offset',
    category: 'video',
    group: 'Distort',
    params: [
      { key: 'center', name: 'Shift Center To', kind: 'point', default: centre },
      {
        key: 'blend',
        name: 'Blend With Original',
        kind: 'number',
        default: 0,
        min: 0,
        max: 100,
        hardMin: 0,
        hardMax: 100,
        unit: '%',
      },
    ],
    render: (fx, input, v) => {
      const [x = 0, y = 0] = vec(v, 'center', [fx.width / fx.scale / 2, fx.height / fx.scale / 2]);
      return fx.run(OFFSET, [input], {
        u_shift: [x * fx.scale - fx.width / 2, y * fx.scale - fx.height / 2],
        u_blend: num(v, 'blend') / 100,
      });
    },
  },
];
