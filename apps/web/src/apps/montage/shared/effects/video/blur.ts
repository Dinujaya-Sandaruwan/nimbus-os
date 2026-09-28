/** Premiere's Blur & Sharpen folder. Sizes are in the clip's pixels. */
import type { EffectDef } from '../types';
import { bool, num, str } from '../types';
import { blur, shader } from './glsl';

const DIRECTIONAL = shader(
  'uniform vec2 u_dir; uniform float u_length;',
  `vec2 p = pixel();
   vec4 sum = vec4(0.0);
   float total = 0.0;
   for (int i = -24; i <= 24; i++) {
     float t = float(i) / 24.0;
     float w = 1.0 - abs(t);
     sum += at(p + u_dir * t * u_length * 0.5) * w;
     total += w;
   }
   outColor = sum / total;`,
);

const SHARPEN = shader(
  'uniform float u_amount;',
  `vec2 p = pixel();
   vec4 c = at(p);
   vec4 around = at(p + vec2(1.0, 0.0)) + at(p - vec2(1.0, 0.0)) + at(p + vec2(0.0, 1.0)) + at(p - vec2(0.0, 1.0));
   vec4 sharp = c + (c * 4.0 - around) * u_amount;
   outColor = vec4(clamp(sharp.rgb, 0.0, sharp.a), c.a);`,
);

const UNSHARP = shader(
  'uniform sampler2D u_input1; uniform float u_amount; uniform float u_threshold;',
  `vec4 c = texture(u_input, v_uv);
   vec4 soft = texture(u_input1, v_uv);
   vec3 diff = c.rgb - soft.rgb;
   float edge = step(u_threshold, max(abs(diff.r), max(abs(diff.g), abs(diff.b))));
   outColor = vec4(clamp(c.rgb + diff * u_amount * edge, 0.0, c.a), c.a);`,
);

export const BLUR_EFFECTS: EffectDef[] = [
  {
    type: 'gaussian-blur',
    name: 'Gaussian Blur',
    category: 'video',
    group: 'Blur & Sharpen',
    params: [
      {
        key: 'blurriness',
        name: 'Blurriness',
        kind: 'number',
        default: 0,
        min: 0,
        max: 100,
        hardMin: 0,
        hardMax: 3000,
        step: 0.1,
      },
      {
        key: 'dimensions',
        name: 'Blur Dimensions',
        kind: 'choice',
        default: 'both',
        options: [
          { value: 'both', label: 'Horizontal and Vertical' },
          { value: 'horizontal', label: 'Horizontal' },
          { value: 'vertical', label: 'Vertical' },
        ],
      },
      { key: 'repeatEdges', name: 'Repeat Edge Pixels', kind: 'boolean', default: false },
    ],
    render: (fx, input, v) => {
      const dimensions = str(v, 'dimensions', 'both');
      return blur(fx, input, num(v, 'blurriness') * fx.scale, {
        horizontal: dimensions !== 'vertical',
        vertical: dimensions !== 'horizontal',
        repeatEdges: bool(v, 'repeatEdges'),
      });
    },
  },
  {
    type: 'directional-blur',
    name: 'Directional Blur',
    category: 'video',
    group: 'Blur & Sharpen',
    params: [
      { key: 'direction', name: 'Direction', kind: 'angle', default: 0 },
      {
        key: 'length',
        name: 'Blur Length',
        kind: 'number',
        default: 0,
        min: 0,
        max: 100,
        hardMin: 0,
        hardMax: 1000,
      },
    ],
    render: (fx, input, v) => {
      const length = num(v, 'length') * fx.scale;
      if (length < 0.5) return input;
      // 0° blurs up and down, as in Premiere.
      const angle = (num(v, 'direction') * Math.PI) / 180;
      return fx.run(DIRECTIONAL, [input], {
        u_dir: [Math.sin(angle), -Math.cos(angle)],
        u_length: length,
      });
    },
  },
  {
    type: 'sharpen',
    name: 'Sharpen',
    category: 'video',
    group: 'Blur & Sharpen',
    params: [
      {
        key: 'amount',
        name: 'Sharpen Amount',
        kind: 'number',
        default: 0,
        min: 0,
        max: 100,
        hardMin: 0,
        hardMax: 4000,
      },
    ],
    render: (fx, input, v) =>
      num(v, 'amount') === 0
        ? input
        : fx.run(SHARPEN, [input], { u_amount: num(v, 'amount') / 100 }),
  },
  {
    type: 'unsharp-mask',
    name: 'Unsharp Mask',
    category: 'video',
    group: 'Blur & Sharpen',
    params: [
      {
        key: 'amount',
        name: 'Amount',
        kind: 'number',
        default: 50,
        min: 0,
        max: 500,
        hardMin: 0,
        unit: '%',
      },
      {
        key: 'radius',
        name: 'Radius',
        kind: 'number',
        default: 1,
        min: 0.1,
        max: 50,
        hardMin: 0.1,
        hardMax: 250,
        step: 0.1,
      },
      {
        key: 'threshold',
        name: 'Threshold',
        kind: 'number',
        default: 0,
        min: 0,
        max: 255,
        hardMin: 0,
        hardMax: 255,
      },
    ],
    render: (fx, input, v) => {
      const soft = blur(fx, input, num(v, 'radius', 1) * 3 * fx.scale, { repeatEdges: true });
      if (soft === input) return input;
      return fx.run(UNSHARP, [input, soft], {
        u_amount: num(v, 'amount', 50) / 100,
        u_threshold: num(v, 'threshold') / 255,
      });
    },
  },
];
