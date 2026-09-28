/**
 * Premiere's Transform folder, and the Transform and Mirror effects from
 * Distort: effects that move, flip or trim the clip's picture. Points and
 * sizes are in the clip's pixels.
 */
import { invert, type Matrix } from '../../render/layers';
import type { EffectDef, FxContext, Values } from '../types';
import { bool, num, vec } from '../types';
import { shader } from './glsl';

const percent = { kind: 'number', min: 0, max: 100, hardMin: 0, hardMax: 100, unit: '%' } as const;

const FLIP = shader(
  'uniform vec2 u_flip;',
  'outColor = texture(u_input, mix(v_uv, 1.0 - v_uv, u_flip));',
);

const CROP = shader(
  'uniform vec4 u_crop; uniform bool u_zoom; uniform float u_feather;',
  `vec2 p = pixel();
   vec2 low = u_crop.xy * u_size;
   vec2 high = (1.0 - u_crop.zw) * u_size;
   if (u_zoom) {
     vec2 source = mix(low, high, v_uv);
     outColor = at(source);
     return;
   }
   vec2 d = min(p - low, high - p);
   float edge = min(d.x, d.y);
   float keep = u_feather > 0.0 ? clamp(edge / u_feather, 0.0, 1.0) : step(0.0, edge);
   outColor = at(p) * keep;`,
);

const EDGE_FEATHER = shader(
  'uniform float u_amount;',
  `vec2 p = pixel();
   vec2 d = min(p, u_size - p);
   float keep = clamp(min(d.x, d.y) / max(u_amount, 0.001), 0.0, 1.0);
   outColor = texture(u_input, v_uv) * keep;`,
);

/** Samples through an inverse matrix given as its two rows. */
const RESAMPLE = shader(
  'uniform vec3 u_row0; uniform vec3 u_row1; uniform float u_opacity;',
  `vec3 p = vec3(pixel(), 1.0);
   outColor = inside(vec2(dot(u_row0, p), dot(u_row1, p))) * u_opacity;`,
);

const MIRROR = shader(
  'uniform vec2 u_center; uniform vec2 u_normal;',
  `vec2 p = pixel();
   float side = dot(p - u_center, u_normal);
   if (side > 0.0) p -= 2.0 * side * u_normal;
   outColor = inside(p);`,
);

/** Premiere's Transform effect: Motion again, plus skew, inside the effect stack. */
function transformMatrix(fx: FxContext, v: Values): Matrix {
  const s = fx.scale;
  const [ax = 0, ay = 0] = vec(v, 'anchor', [fx.width / s / 2, fx.height / s / 2]);
  const [px = 0, py = 0] = vec(v, 'position', [fx.width / s / 2, fx.height / s / 2]);
  const height = num(v, 'scaleHeight', 100) / 100;
  const width = bool(v, 'uniformScale') ? height : num(v, 'scaleWidth', 100) / 100;
  const skew = Math.tan((num(v, 'skew') * Math.PI) / 180);
  const axis = (num(v, 'skewAxis') * Math.PI) / 180;
  const angle = (num(v, 'rotation') * Math.PI) / 180;
  // Position · Rotate · Skew (along its axis) · Scale · -Anchor, in target pixels.
  const rotate = (t: number): Matrix => [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0];
  const mul = (m: Matrix, n: Matrix): Matrix => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  let m: Matrix = [1, 0, 0, 1, px * s, py * s];
  m = mul(m, rotate(angle));
  m = mul(m, rotate(axis));
  m = mul(m, [1, 0, -skew, 1, 0, 0]);
  m = mul(m, rotate(-axis));
  m = mul(m, [width, 0, 0, height, 0, 0]);
  return mul(m, [1, 0, 0, 1, -ax * s, -ay * s]);
}

const centre = (c: { width: number; height: number }) => [c.width / 2, c.height / 2];

export const TRANSFORM_EFFECTS: EffectDef[] = [
  {
    type: 'crop',
    name: 'Crop',
    category: 'video',
    group: 'Transform',
    params: [
      { key: 'left', name: 'Left', default: 0, ...percent },
      { key: 'top', name: 'Top', default: 0, ...percent },
      { key: 'right', name: 'Right', default: 0, ...percent },
      { key: 'bottom', name: 'Bottom', default: 0, ...percent },
      { key: 'zoom', name: 'Zoom', kind: 'boolean', default: false },
      {
        key: 'feather',
        name: 'Edge Feather',
        kind: 'number',
        default: 0,
        min: 0,
        max: 100,
        hardMin: 0,
      },
    ],
    render: (fx, input, v) =>
      fx.run(CROP, [input], {
        u_crop: [
          num(v, 'left') / 100,
          num(v, 'top') / 100,
          num(v, 'right') / 100,
          num(v, 'bottom') / 100,
        ],
        u_zoom: bool(v, 'zoom'),
        u_feather: num(v, 'feather') * fx.scale,
      }),
  },
  {
    type: 'horizontal-flip',
    name: 'Horizontal Flip',
    category: 'video',
    group: 'Transform',
    params: [],
    render: (fx, input) => fx.run(FLIP, [input], { u_flip: [1, 0] }),
  },
  {
    type: 'vertical-flip',
    name: 'Vertical Flip',
    category: 'video',
    group: 'Transform',
    params: [],
    render: (fx, input) => fx.run(FLIP, [input], { u_flip: [0, 1] }),
  },
  {
    type: 'edge-feather',
    name: 'Edge Feather',
    category: 'video',
    group: 'Transform',
    params: [
      { key: 'amount', name: 'Amount', kind: 'number', default: 0, min: 0, max: 100, hardMin: 0 },
    ],
    render: (fx, input, v) =>
      num(v, 'amount') <= 0
        ? input
        : fx.run(EDGE_FEATHER, [input], { u_amount: num(v, 'amount') * fx.scale }),
  },
  {
    type: 'transform',
    name: 'Transform',
    category: 'video',
    group: 'Distort',
    params: [
      { key: 'anchor', name: 'Anchor Point', kind: 'point', default: centre },
      { key: 'position', name: 'Position', kind: 'point', default: centre },
      { key: 'uniformScale', name: 'Uniform Scale', kind: 'boolean', default: true },
      {
        key: 'scaleHeight',
        name: 'Scale Height',
        kind: 'number',
        default: 100,
        min: 0,
        max: 600,
        hardMin: 0,
        hardMax: 10000,
      },
      {
        key: 'scaleWidth',
        name: 'Scale Width',
        kind: 'number',
        default: 100,
        min: 0,
        max: 600,
        hardMin: 0,
        hardMax: 10000,
      },
      {
        key: 'skew',
        name: 'Skew',
        kind: 'number',
        default: 0,
        min: -70,
        max: 70,
        hardMin: -70,
        hardMax: 70,
      },
      { key: 'skewAxis', name: 'Skew Axis', kind: 'angle', default: 0 },
      { key: 'rotation', name: 'Rotation', kind: 'angle', default: 0 },
      { key: 'opacity', name: 'Opacity', default: 100, ...percent },
    ],
    render: (fx, input, v) => {
      const inverse = invert(transformMatrix(fx, v));
      if (!inverse)
        return fx.run(RESAMPLE, [input], { u_row0: [0, 0, -1], u_row1: [0, 0, -1], u_opacity: 0 });
      return fx.run(RESAMPLE, [input], {
        u_row0: [inverse[0], inverse[2], inverse[4]],
        u_row1: [inverse[1], inverse[3], inverse[5]],
        u_opacity: num(v, 'opacity', 100) / 100,
      });
    },
  },
  {
    type: 'mirror',
    name: 'Mirror',
    category: 'video',
    group: 'Distort',
    params: [
      { key: 'center', name: 'Reflection Center', kind: 'point', default: centre },
      { key: 'angle', name: 'Reflection Angle', kind: 'angle', default: 0 },
    ],
    render: (fx, input, v) => {
      const [x = 0, y = 0] = vec(v, 'center', [fx.width / fx.scale / 2, fx.height / fx.scale / 2]);
      const angle = (num(v, 'angle') * Math.PI) / 180;
      // At 0° the right half reflects the left, as in Premiere.
      return fx.run(MIRROR, [input], {
        u_center: [x * fx.scale, y * fx.scale],
        u_normal: [Math.cos(angle), Math.sin(angle)],
      });
    },
  },
];
