/**
 * Effects that change each pixel's colour on its own: Premiere's Adjust,
 * Channel, Color Correction and Image Control folders.
 */
import type { EffectDef } from '../types';
import { num, str, vec } from '../types';
import { colorShader, rgb } from './glsl';

const percent = { kind: 'number', min: 0, max: 100, hardMin: 0, hardMax: 100, unit: '%' } as const;

const BRIGHTNESS_CONTRAST = colorShader(
  'uniform float u_brightness; uniform float u_contrast;',
  'c = (c + u_brightness - 0.5) * u_contrast + 0.5;',
);

const PROC_AMP = colorShader(
  `uniform float u_brightness; uniform float u_contrast; uniform float u_hue; uniform float u_saturation;
   vec3 hueTurn(vec3 c, float angle) {
     const vec3 k = vec3(0.57735);
     float cosA = cos(angle);
     return c * cosA + cross(k, c) * sin(angle) + k * dot(k, c) * (1.0 - cosA);
   }`,
  `c = (c + u_brightness - 0.5) * u_contrast + 0.5;
   c = hueTurn(c, u_hue);
   c = mix(vec3(luma(c)), c, u_saturation);`,
);

const TINT = colorShader(
  'uniform vec3 u_black; uniform vec3 u_white; uniform float u_amount;',
  'c = mix(c, mix(u_black, u_white, luma(c)), u_amount);',
);

const BLACK_WHITE = colorShader('', 'c = vec3(luma(c));');

const GAMMA = colorShader('uniform float u_gamma;', 'c = pow(max(c, 0.0), vec3(u_gamma));');

const INVERT = colorShader(
  'uniform int i_channel; uniform float u_blend;',
  `vec3 inverted = c;
   float alpha = a;
   if (i_channel == 0) inverted = 1.0 - c;
   else if (i_channel == 1) inverted.r = 1.0 - c.r;
   else if (i_channel == 2) inverted.g = 1.0 - c.g;
   else if (i_channel == 3) inverted.b = 1.0 - c.b;
   else alpha = 1.0 - a;
   c = mix(inverted, c, u_blend);
   a = mix(alpha, a, u_blend);`,
);

const LEAVE_COLOR = colorShader(
  'uniform vec3 u_key; uniform float u_amount; uniform float u_tolerance; uniform float u_softness;',
  `float d = distance(c, u_key) / 1.732;
   float keep = 1.0 - smoothstep(u_tolerance, u_tolerance + u_softness + 0.0001, d);
   c = mix(c, vec3(luma(c)), u_amount * (1.0 - keep));`,
);

export const COLOR_EFFECTS: EffectDef[] = [
  {
    type: 'brightness-contrast',
    name: 'Brightness & Contrast',
    category: 'video',
    group: 'Color Correction',
    params: [
      { key: 'brightness', name: 'Brightness', kind: 'number', default: 0, min: -100, max: 100 },
      { key: 'contrast', name: 'Contrast', kind: 'number', default: 0, min: -100, max: 100 },
    ],
    render: (fx, input, v) =>
      fx.run(BRIGHTNESS_CONTRAST, [input], {
        u_brightness: num(v, 'brightness') / 200,
        u_contrast: Math.max(0, 1 + num(v, 'contrast') / 100),
      }),
  },
  {
    type: 'tint',
    name: 'Tint',
    category: 'video',
    group: 'Color Correction',
    params: [
      { key: 'black', name: 'Map Black To', kind: 'color', default: [0, 0, 0] },
      { key: 'white', name: 'Map White To', kind: 'color', default: [1, 1, 1] },
      { key: 'amount', name: 'Amount to Tint', default: 100, ...percent },
    ],
    render: (fx, input, v) =>
      fx.run(TINT, [input], {
        u_black: rgb(vec(v, 'black', [0, 0, 0])),
        u_white: rgb(vec(v, 'white', [1, 1, 1])),
        u_amount: num(v, 'amount') / 100,
      }),
  },
  {
    type: 'leave-color',
    name: 'Leave Color',
    category: 'video',
    group: 'Color Correction',
    params: [
      { key: 'amount', name: 'Amount to Decolor', default: 100, ...percent },
      { key: 'color', name: 'Color To Leave', kind: 'color', default: [1, 0, 0] },
      { key: 'tolerance', name: 'Tolerance', default: 20, ...percent },
      { key: 'softness', name: 'Edge Softness', default: 10, ...percent },
    ],
    render: (fx, input, v) =>
      fx.run(LEAVE_COLOR, [input], {
        u_key: rgb(vec(v, 'color', [1, 0, 0])),
        u_amount: num(v, 'amount') / 100,
        u_tolerance: num(v, 'tolerance') / 100,
        u_softness: num(v, 'softness') / 100,
      }),
  },
  {
    type: 'proc-amp',
    name: 'ProcAmp',
    category: 'video',
    group: 'Adjust',
    params: [
      { key: 'brightness', name: 'Brightness', kind: 'number', default: 0, min: -100, max: 100 },
      {
        key: 'contrast',
        name: 'Contrast',
        kind: 'number',
        default: 100,
        min: 0,
        max: 200,
        hardMin: 0,
      },
      { key: 'hue', name: 'Hue', kind: 'angle', default: 0 },
      {
        key: 'saturation',
        name: 'Saturation',
        kind: 'number',
        default: 100,
        min: 0,
        max: 200,
        hardMin: 0,
      },
    ],
    render: (fx, input, v) =>
      fx.run(PROC_AMP, [input], {
        u_brightness: num(v, 'brightness') / 100,
        u_contrast: num(v, 'contrast', 100) / 100,
        u_hue: (num(v, 'hue') * Math.PI) / 180,
        u_saturation: num(v, 'saturation', 100) / 100,
      }),
  },
  {
    type: 'black-white',
    name: 'Black & White',
    category: 'video',
    group: 'Image Control',
    params: [],
    render: (fx, input) => fx.run(BLACK_WHITE, [input], {}),
  },
  {
    type: 'gamma-correction',
    name: 'Gamma Correction',
    category: 'video',
    group: 'Image Control',
    params: [
      {
        key: 'gamma',
        name: 'Gamma',
        kind: 'number',
        default: 10,
        min: 1,
        max: 28,
        hardMin: 1,
        hardMax: 28,
      },
    ],
    render: (fx, input, v) => fx.run(GAMMA, [input], { u_gamma: num(v, 'gamma', 10) / 10 }),
  },
  {
    type: 'invert',
    name: 'Invert',
    category: 'video',
    group: 'Channel',
    params: [
      {
        key: 'channel',
        name: 'Channel',
        kind: 'choice',
        default: 'rgb',
        options: [
          { value: 'rgb', label: 'RGB' },
          { value: 'red', label: 'Red' },
          { value: 'green', label: 'Green' },
          { value: 'blue', label: 'Blue' },
          { value: 'alpha', label: 'Alpha' },
        ],
      },
      { key: 'blend', name: 'Blend With Original', default: 0, ...percent },
    ],
    render: (fx, input, v) =>
      fx.run(INVERT, [input], {
        i_channel: ['rgb', 'red', 'green', 'blue', 'alpha'].indexOf(str(v, 'channel', 'rgb')),
        u_blend: num(v, 'blend') / 100,
      }),
  },
];
