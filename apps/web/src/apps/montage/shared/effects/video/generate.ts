/**
 * Premiere's Generate folder, and Drop Shadow from Perspective: effects
 * that paint something new over or under the picture.
 */
import type { EffectDef } from '../types';
import { bool, num, str, vec } from '../types';
import { blur, MIX, OVER, rgb, shader } from './glsl';

const percent = { kind: 'number', min: 0, max: 100, hardMin: 0, hardMax: 100, unit: '%' } as const;
const at = (x: number, y: number) => (c: { width: number; height: number }) => [
  c.width * x,
  c.height * y,
];

const RAMP = shader(
  'uniform vec2 u_start; uniform vec2 u_end; uniform vec3 u_from; uniform vec3 u_to; uniform bool u_radial; uniform float u_scatter;',
  `vec2 p = pixel();
   vec2 span = u_end - u_start;
   float t = u_radial
     ? length(p - u_start) / max(length(span), 0.001)
     : dot(p - u_start, span) / max(dot(span, span), 0.001);
   t = clamp(t + (hash(p) - 0.5) * u_scatter, 0.0, 1.0);
   outColor = vec4(mix(u_from, u_to, t), 1.0);`,
);

const FOUR_COLOR = shader(
  `uniform vec2 u_p0; uniform vec2 u_p1; uniform vec2 u_p2; uniform vec2 u_p3;
   uniform vec3 u_c0; uniform vec3 u_c1; uniform vec3 u_c2; uniform vec3 u_c3;
   uniform float u_blend; uniform float u_jitter; uniform float u_opacity;`,
  `vec2 p = pixel();
   // Inverse-distance weights; Blend softens how sharply each colour falls off.
   float power = 1.0 + 4.0 / max(u_blend, 0.01);
   float w0 = 1.0 / pow(max(distance(p, u_p0), 0.5), power);
   float w1 = 1.0 / pow(max(distance(p, u_p1), 0.5), power);
   float w2 = 1.0 / pow(max(distance(p, u_p2), 0.5), power);
   float w3 = 1.0 / pow(max(distance(p, u_p3), 0.5), power);
   vec3 c = (u_c0 * w0 + u_c1 * w1 + u_c2 * w2 + u_c3 * w3) / (w0 + w1 + w2 + w3);
   c += (hash(p) - 0.5) * u_jitter;
   vec4 base = texture(u_input, v_uv);
   vec4 top = vec4(clamp(c, 0.0, 1.0), 1.0) * u_opacity;
   outColor = top + base * (1.0 - top.a);`,
);

const CHECKERBOARD = shader(
  'uniform vec2 u_anchor; uniform vec2 u_cell; uniform vec3 u_color; uniform float u_opacity;',
  `vec2 cell = floor((pixel() - u_anchor) / u_cell);
   float on = mod(cell.x + cell.y, 2.0);
   vec4 base = texture(u_input, v_uv);
   vec4 top = vec4(u_color, 1.0) * on * u_opacity;
   outColor = top + base * (1.0 - top.a);`,
);

const CIRCLE = shader(
  'uniform vec2 u_center; uniform float u_radius; uniform float u_feather; uniform vec3 u_color; uniform float u_opacity; uniform bool u_invert;',
  `float d = distance(pixel(), u_center);
   float cover = 1.0 - smoothstep(u_radius - u_feather * 0.5 - 0.5, u_radius + u_feather * 0.5 + 0.5, d);
   if (u_invert) cover = 1.0 - cover;
   vec4 base = texture(u_input, v_uv);
   vec4 top = vec4(u_color, 1.0) * cover * u_opacity;
   outColor = top + base * (1.0 - top.a);`,
);

const GRID = shader(
  'uniform vec2 u_anchor; uniform vec2 u_cell; uniform float u_border; uniform vec3 u_color; uniform float u_opacity;',
  `vec2 q = mod(pixel() - u_anchor, u_cell);
   vec2 d = min(q, u_cell - q);
   float line = 1.0 - smoothstep(u_border * 0.5, u_border * 0.5 + 1.0, min(d.x, d.y));
   vec4 base = texture(u_input, v_uv);
   vec4 top = vec4(u_color, 1.0) * line * u_opacity;
   outColor = top + base * (1.0 - top.a);`,
);

/** The picture's alpha, moved and coloured, as a shadow to blur. */
const SHADOW = shader(
  'uniform vec2 u_offset; uniform vec3 u_color; uniform float u_opacity;',
  'outColor = vec4(u_color, 1.0) * inside(pixel() - u_offset).a * u_opacity;',
);

export const GENERATE_EFFECTS: EffectDef[] = [
  {
    type: 'gradient-ramp',
    name: 'Ramp',
    category: 'video',
    group: 'Generate',
    params: [
      { key: 'start', name: 'Start of Ramp', kind: 'point', default: at(0.5, 0) },
      { key: 'startColor', name: 'Start Color', kind: 'color', default: [0, 0, 0] },
      { key: 'end', name: 'End of Ramp', kind: 'point', default: at(0.5, 1) },
      { key: 'endColor', name: 'End Color', kind: 'color', default: [1, 1, 1] },
      {
        key: 'shape',
        name: 'Ramp Shape',
        kind: 'choice',
        default: 'linear',
        options: [
          { value: 'linear', label: 'Linear Ramp' },
          { value: 'radial', label: 'Radial Ramp' },
        ],
      },
      {
        key: 'scatter',
        name: 'Ramp Scatter',
        kind: 'number',
        default: 0,
        min: 0,
        max: 100,
        hardMin: 0,
      },
      { key: 'blend', name: 'Blend With Original', default: 0, ...percent },
    ],
    render: (fx, input, v) => {
      const s = fx.scale;
      const [sx = 0, sy = 0] = vec(v, 'start', [0, 0]);
      const [ex = 0, ey = 0] = vec(v, 'end', [0, fx.height / s]);
      const ramp = fx.run(RAMP, [input], {
        u_start: [sx * s, sy * s],
        u_end: [ex * s, ey * s],
        u_from: rgb(vec(v, 'startColor', [0, 0, 0])),
        u_to: rgb(vec(v, 'endColor', [1, 1, 1])),
        u_radial: str(v, 'shape', 'linear') === 'radial',
        u_scatter: num(v, 'scatter') / 100,
      });
      return fx.run(MIX, [input, ramp], { u_amount: 1 - num(v, 'blend') / 100 });
    },
  },
  {
    type: 'four-color-gradient',
    name: '4-Color Gradient',
    category: 'video',
    group: 'Generate',
    params: [
      { key: 'point1', name: 'Point 1', kind: 'point', default: at(0.1, 0.1) },
      { key: 'color1', name: 'Color 1', kind: 'color', default: [1, 1, 0] },
      { key: 'point2', name: 'Point 2', kind: 'point', default: at(0.9, 0.1) },
      { key: 'color2', name: 'Color 2', kind: 'color', default: [0, 1, 0] },
      { key: 'point3', name: 'Point 3', kind: 'point', default: at(0.1, 0.9) },
      { key: 'color3', name: 'Color 3', kind: 'color', default: [1, 0, 1] },
      { key: 'point4', name: 'Point 4', kind: 'point', default: at(0.9, 0.9) },
      { key: 'color4', name: 'Color 4', kind: 'color', default: [0, 0, 1] },
      { key: 'blend', name: 'Blend', kind: 'number', default: 100, min: 1, max: 500, hardMin: 1 },
      { key: 'jitter', name: 'Jitter', default: 0, ...percent },
      { key: 'opacity', name: 'Opacity', default: 100, ...percent },
    ],
    render: (fx, input, v) => {
      const s = fx.scale;
      const point = (key: string): [number, number] => {
        const [x = 0, y = 0] = vec(v, key, [0, 0]);
        return [x * s, y * s];
      };
      return fx.run(FOUR_COLOR, [input], {
        u_p0: point('point1'),
        u_p1: point('point2'),
        u_p2: point('point3'),
        u_p3: point('point4'),
        u_c0: rgb(vec(v, 'color1', [1, 1, 0])),
        u_c1: rgb(vec(v, 'color2', [0, 1, 0])),
        u_c2: rgb(vec(v, 'color3', [1, 0, 1])),
        u_c3: rgb(vec(v, 'color4', [0, 0, 1])),
        u_blend: num(v, 'blend', 100) / 100,
        u_jitter: num(v, 'jitter') / 100,
        u_opacity: num(v, 'opacity', 100) / 100,
      });
    },
  },
  {
    type: 'checkerboard',
    name: 'Checkerboard',
    category: 'video',
    group: 'Generate',
    params: [
      { key: 'anchor', name: 'Anchor', kind: 'point', default: at(0, 0) },
      { key: 'width', name: 'Width', kind: 'number', default: 64, min: 1, max: 1000, hardMin: 1 },
      { key: 'height', name: 'Height', kind: 'number', default: 64, min: 1, max: 1000, hardMin: 1 },
      { key: 'color', name: 'Color', kind: 'color', default: [1, 1, 1] },
      { key: 'opacity', name: 'Opacity', default: 100, ...percent },
    ],
    render: (fx, input, v) => {
      const [x = 0, y = 0] = vec(v, 'anchor', [0, 0]);
      return fx.run(CHECKERBOARD, [input], {
        u_anchor: [x * fx.scale, y * fx.scale],
        u_cell: [num(v, 'width', 64) * fx.scale, num(v, 'height', 64) * fx.scale],
        u_color: rgb(vec(v, 'color', [1, 1, 1])),
        u_opacity: num(v, 'opacity', 100) / 100,
      });
    },
  },
  {
    type: 'circle',
    name: 'Circle',
    category: 'video',
    group: 'Generate',
    params: [
      { key: 'center', name: 'Center', kind: 'point', default: at(0.5, 0.5) },
      {
        key: 'radius',
        name: 'Radius',
        kind: 'number',
        default: 100,
        min: 0,
        max: 1000,
        hardMin: 0,
      },
      { key: 'feather', name: 'Feather', kind: 'number', default: 0, min: 0, max: 500, hardMin: 0 },
      { key: 'invert', name: 'Invert Circle', kind: 'boolean', default: false },
      { key: 'color', name: 'Color', kind: 'color', default: [1, 1, 1] },
      { key: 'opacity', name: 'Opacity', default: 100, ...percent },
    ],
    render: (fx, input, v) => {
      const [x = 0, y = 0] = vec(v, 'center', [0, 0]);
      return fx.run(CIRCLE, [input], {
        u_center: [x * fx.scale, y * fx.scale],
        u_radius: num(v, 'radius', 100) * fx.scale,
        u_feather: num(v, 'feather') * fx.scale,
        u_invert: bool(v, 'invert'),
        u_color: rgb(vec(v, 'color', [1, 1, 1])),
        u_opacity: num(v, 'opacity', 100) / 100,
      });
    },
  },
  {
    type: 'grid',
    name: 'Grid',
    category: 'video',
    group: 'Generate',
    params: [
      { key: 'anchor', name: 'Anchor', kind: 'point', default: at(0, 0) },
      { key: 'width', name: 'Width', kind: 'number', default: 64, min: 2, max: 1000, hardMin: 2 },
      { key: 'height', name: 'Height', kind: 'number', default: 64, min: 2, max: 1000, hardMin: 2 },
      {
        key: 'border',
        name: 'Border',
        kind: 'number',
        default: 2,
        min: 0,
        max: 50,
        hardMin: 0,
        step: 0.1,
      },
      { key: 'color', name: 'Color', kind: 'color', default: [1, 1, 1] },
      { key: 'opacity', name: 'Opacity', default: 100, ...percent },
    ],
    render: (fx, input, v) => {
      const [x = 0, y = 0] = vec(v, 'anchor', [0, 0]);
      return fx.run(GRID, [input], {
        u_anchor: [x * fx.scale, y * fx.scale],
        u_cell: [num(v, 'width', 64) * fx.scale, num(v, 'height', 64) * fx.scale],
        u_border: num(v, 'border', 2) * fx.scale,
        u_color: rgb(vec(v, 'color', [1, 1, 1])),
        u_opacity: num(v, 'opacity', 100) / 100,
      });
    },
  },
  {
    type: 'drop-shadow',
    name: 'Drop Shadow',
    category: 'video',
    group: 'Perspective',
    // After Motion, so the shadow falls outside a scaled-down picture.
    stage: 'layer',
    params: [
      { key: 'color', name: 'Shadow Color', kind: 'color', default: [0, 0, 0] },
      { key: 'opacity', name: 'Opacity', default: 50, ...percent },
      { key: 'direction', name: 'Direction', kind: 'angle', default: 135 },
      {
        key: 'distance',
        name: 'Distance',
        kind: 'number',
        default: 5,
        min: 0,
        max: 120,
        hardMin: 0,
      },
      {
        key: 'softness',
        name: 'Softness',
        kind: 'number',
        default: 0,
        min: 0,
        max: 250,
        hardMin: 0,
      },
      { key: 'shadowOnly', name: 'Shadow Only', kind: 'boolean', default: false },
    ],
    render: (fx, input, v) => {
      // 0° casts the shadow straight up; 135° down and to the right.
      const angle = (num(v, 'direction', 135) * Math.PI) / 180;
      const distance = num(v, 'distance', 5) * fx.scale;
      let shadow = fx.run(SHADOW, [input], {
        u_offset: [Math.sin(angle) * distance, -Math.cos(angle) * distance],
        u_color: rgb(vec(v, 'color', [0, 0, 0])),
        u_opacity: num(v, 'opacity', 50) / 100,
      });
      shadow = blur(fx, shadow, num(v, 'softness') * fx.scale);
      return bool(v, 'shadowOnly') ? shadow : fx.run(OVER, [shadow, input], {});
    },
  },
];
