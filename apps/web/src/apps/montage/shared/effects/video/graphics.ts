/**
 * A graphic's layers: Text and Shape, as Premiere's Essential Graphics
 * makes them. Each is an effect on the graphic clip, so its settings show
 * in Effect Controls, keyframe like any other and stack in order, the
 * last on top. They're kept out of the Effects panel: the Type and shape
 * tools and the Essential Graphics panel add them.
 */
import { drawLayer, FONTS, WEIGHTS } from '../../graphics/draw';
import type { Target } from '../../render/compositor';
import type { EffectDef, FxContext, ParamDef, Values } from '../types';
import { OVER } from './glsl';
import { canvasFor } from './text';

const percent = { kind: 'number', min: 0, max: 100, hardMin: 0, hardMax: 100, unit: '%' } as const;
const pixels = { kind: 'number', min: 0, max: 100, hardMin: 0, unit: 'px' } as const;

const transform: ParamDef[] = [
  {
    key: 'position',
    name: 'Position',
    kind: 'point',
    default: (c) => [c.width / 2, c.height / 2],
  },
  {
    key: 'scale',
    name: 'Scale',
    kind: 'number',
    default: 100,
    min: 0,
    max: 400,
    hardMin: 0,
    unit: '%',
  },
  { key: 'rotation', name: 'Rotation', kind: 'angle', default: 0 },
  { key: 'opacity', name: 'Opacity', default: 100, ...percent },
];

const appearance: ParamDef[] = [
  { key: 'fill', name: 'Fill', kind: 'boolean', default: true },
  { key: 'fillColor', name: 'Fill Color', kind: 'color', default: [1, 1, 1] },
  { key: 'stroke', name: 'Stroke', kind: 'boolean', default: false },
  { key: 'strokeColor', name: 'Stroke Color', kind: 'color', default: [0, 0, 0] },
  { key: 'strokeWidth', name: 'Stroke Width', default: 4, ...pixels },
  { key: 'shadow', name: 'Shadow', kind: 'boolean', default: false },
  { key: 'shadowColor', name: 'Shadow Color', kind: 'color', default: [0, 0, 0] },
  { key: 'shadowOpacity', name: 'Shadow Opacity', default: 75, ...percent },
  { key: 'shadowAngle', name: 'Shadow Angle', kind: 'angle', default: 135 },
  { key: 'shadowDistance', name: 'Shadow Distance', default: 10, ...pixels },
  { key: 'shadowBlur', name: 'Shadow Blur', default: 10, ...pixels },
];

const travel: ParamDef = {
  key: 'travel',
  name: 'Roll and Crawl',
  kind: 'choice',
  default: 'none',
  options: [
    { value: 'none', label: 'Still' },
    { value: 'roll', label: 'Roll' },
    { value: 'crawl', label: 'Crawl' },
  ],
};

/** How far through its clip the frame being drawn is, 0 to 1. */
function progress(fx: FxContext): number {
  const { clip } = fx;
  return clip.duration <= 1 ? 0 : (fx.frame - clip.start) / (clip.duration - 1);
}

function render(type: string) {
  return (fx: FxContext, input: Target, v: Values) => {
    const canvas = canvasFor(fx.width, fx.height);
    const context = canvas.getContext('2d');
    if (!context) return input;
    context.clearRect(0, 0, fx.width, fx.height);
    const frame = { width: fx.width / fx.scale, height: fx.height / fx.scale };
    drawLayer(context, type, v, fx.scale, frame, progress(fx));
    return fx.run(OVER, [input, fx.upload(canvas)], {});
  };
}

export const GRAPHIC_EFFECTS: EffectDef[] = [
  {
    type: 'graphic-text',
    name: 'Text',
    category: 'video',
    group: 'Graphics',
    params: [
      { key: 'text', name: 'Source Text', kind: 'text', default: 'New Text' },
      {
        key: 'font',
        name: 'Font',
        kind: 'choice',
        default: FONTS[0]?.value ?? 'sans-serif',
        options: FONTS,
      },
      { key: 'weight', name: 'Font Style', kind: 'choice', default: '700', options: WEIGHTS },
      { key: 'italic', name: 'Italic', kind: 'boolean', default: false },
      {
        key: 'size',
        name: 'Font Size',
        kind: 'number',
        default: 100,
        min: 8,
        max: 400,
        hardMin: 1,
      },
      {
        key: 'align',
        name: 'Alignment',
        kind: 'choice',
        default: 'center',
        options: [
          { value: 'left', label: 'Left' },
          { value: 'center', label: 'Center' },
          { value: 'right', label: 'Right' },
        ],
      },
      { key: 'tracking', name: 'Tracking', kind: 'number', default: 0, min: -100, max: 500 },
      {
        key: 'leading',
        name: 'Leading',
        kind: 'number',
        default: 0,
        min: -100,
        max: 300,
        unit: 'px',
      },
      ...appearance,
      { key: 'background', name: 'Background', kind: 'boolean', default: false },
      { key: 'backgroundColor', name: 'Background Color', kind: 'color', default: [0, 0, 0] },
      { key: 'backgroundOpacity', name: 'Background Opacity', default: 75, ...percent },
      { key: 'backgroundPadding', name: 'Background Size', default: 20, ...pixels },
      ...transform,
      travel,
    ],
    render: render('graphic-text'),
  },
  {
    type: 'graphic-shape',
    name: 'Shape',
    category: 'video',
    group: 'Graphics',
    params: [
      {
        key: 'shape',
        name: 'Shape',
        kind: 'choice',
        default: 'rectangle',
        options: [
          { value: 'rectangle', label: 'Rectangle' },
          { value: 'ellipse', label: 'Ellipse' },
        ],
      },
      {
        key: 'width',
        name: 'Width',
        kind: 'number',
        default: 400,
        min: 0,
        max: 2000,
        hardMin: 0,
        unit: 'px',
      },
      {
        key: 'height',
        name: 'Height',
        kind: 'number',
        default: 200,
        min: 0,
        max: 2000,
        hardMin: 0,
        unit: 'px',
      },
      {
        key: 'radius',
        name: 'Corner Radius',
        kind: 'number',
        default: 0,
        min: 0,
        max: 200,
        hardMin: 0,
        unit: 'px',
      },
      ...appearance,
      ...transform,
      travel,
    ],
    render: render('graphic-shape'),
  },
];

export function isGraphicLayer(type: string): boolean {
  return type === 'graphic-text' || type === 'graphic-shape';
}
