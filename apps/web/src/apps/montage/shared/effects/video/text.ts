/** Premiere's Video folder: Timecode and Clip Name, burnt into the picture. */
import { getSource } from '../../model/lookup';
import type { Target } from '../../render/compositor';
import { formatTimecode, secondsToFrames } from '../../time';
import type { EffectDef, FxContext, Values } from '../types';
import { num, str, vec } from '../types';
import { OVER } from './glsl';

const percent = { kind: 'number', min: 0, max: 100, hardMin: 0, hardMax: 100, unit: '%' } as const;

/**
 * One canvas per size, drawn afresh each frame, so textures aren't made
 * per frame. Graphic layers draw on them too.
 */
const canvases = new Map<string, OffscreenCanvas>();

export function canvasFor(width: number, height: number): OffscreenCanvas {
  const key = `${String(width)}x${String(height)}`;
  let canvas = canvases.get(key);
  if (!canvas) {
    if (canvases.size > 8) canvases.clear();
    canvas = new OffscreenCanvas(width, height);
    canvases.set(key, canvas);
  }
  return canvas;
}

/** Writes `text` in a dark box centred on `position` (clip pixels), then lays it over the picture. */
function burnIn(fx: FxContext, input: Target, v: Values, text: string): Target {
  const canvas = canvasFor(fx.width, fx.height);
  const context = canvas.getContext('2d');
  if (!context) return input;
  context.clearRect(0, 0, fx.width, fx.height);
  const [x = 0, y = 0] = vec(v, 'position', [fx.width / fx.scale / 2, fx.height / fx.scale / 2]);
  const size = Math.max(4, (num(v, 'size', 15) / 100) * fx.height * 0.4);
  context.font = `${String(size)}px ui-monospace, "SF Mono", Menlo, monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const width = context.measureText(text).width;
  const pad = size * 0.25;
  const px = x * fx.scale;
  const py = y * fx.scale;
  context.fillStyle = `rgba(0, 0, 0, ${String(num(v, 'box', 50) / 100)})`;
  context.fillRect(px - width / 2 - pad, py - size / 2 - pad, width + pad * 2, size + pad * 2);
  context.fillStyle = '#fff';
  context.fillText(text, px, py);
  return fx.run(OVER, [input, fx.upload(canvas)], {});
}

function timecodeText(fx: FxContext, v: Values): string {
  const rate = fx.sequence.rate;
  let frames: number;
  switch (str(v, 'source', 'media')) {
    case 'sequence':
      frames = fx.frame;
      break;
    case 'generate':
      frames = fx.frame - fx.clip.start + Math.round(num(v, 'start'));
      break;
    default:
      frames = secondsToFrames(fx.time, rate);
  }
  return str(v, 'format', 'timecode') === 'frames'
    ? String(frames)
    : formatTimecode(Math.max(0, frames), rate);
}

const place = [
  {
    key: 'position',
    name: 'Position',
    kind: 'point',
    default: (c: { width: number; height: number }) => [c.width / 2, c.height * 0.85],
  },
  { key: 'size', name: 'Size', default: 15, ...percent },
  { key: 'box', name: 'Opacity', default: 50, ...percent },
] as const;

export const TEXT_EFFECTS: EffectDef[] = [
  {
    type: 'timecode',
    name: 'Timecode',
    category: 'video',
    group: 'Video',
    params: [
      ...place,
      {
        key: 'format',
        name: 'Format',
        kind: 'choice',
        default: 'timecode',
        options: [
          { value: 'timecode', label: 'Timecode' },
          { value: 'frames', label: 'Frames' },
        ],
      },
      {
        key: 'source',
        name: 'Timecode Source',
        kind: 'choice',
        default: 'media',
        options: [
          { value: 'media', label: 'Media' },
          { value: 'sequence', label: 'Sequence' },
          { value: 'generate', label: 'Generate' },
        ],
      },
      {
        key: 'start',
        name: 'Starting Timecode',
        kind: 'number',
        default: 0,
        min: 0,
        max: 100000,
        hardMin: 0,
        step: 1,
        animatable: false,
      },
    ],
    render: (fx, input, v) => burnIn(fx, input, v, timecodeText(fx, v)),
  },
  {
    type: 'clip-name',
    name: 'Clip Name',
    category: 'video',
    group: 'Video',
    params: [
      ...place,
      {
        key: 'display',
        name: 'Display',
        kind: 'choice',
        default: 'clip',
        options: [
          { value: 'clip', label: 'Clip Name' },
          { value: 'file', label: 'File Name' },
        ],
      },
    ],
    render: (fx, input, v) => {
      const item = getSource(fx.project, fx.clip.sourceId);
      const file =
        item?.kind === 'media' ? (item.path.split('/').pop() ?? item.name) : (item?.name ?? '');
      return burnIn(fx, input, v, str(v, 'display', 'clip') === 'file' ? file : fx.clip.name);
    },
  },
];
