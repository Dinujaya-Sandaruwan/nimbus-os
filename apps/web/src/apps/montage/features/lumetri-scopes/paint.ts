/**
 * Drawing the scopes: the counts become traces that glow brighter where
 * more pixels land, under a graticule of levels (waveform, parade,
 * histogram) or colour-bar targets and the skin tone line (vectorscope).
 */
import type { FrameSample } from '../../shared/render/program-feed';
import {
  histogramCounts,
  LEVELS,
  vectorCounts,
  vectorPosition,
  VECTOR_TARGETS,
  waveformCounts,
  type Channel,
} from './scopes';

export type ScopeKind = 'waveform-luma' | 'waveform-rgb' | 'parade' | 'vectorscope' | 'histogram';

export const SCOPES: readonly { kind: ScopeKind; label: string }[] = [
  { kind: 'vectorscope', label: 'Vectorscope YUV' },
  { kind: 'histogram', label: 'Histogram' },
  { kind: 'parade', label: 'Parade (RGB)' },
  { kind: 'waveform-rgb', label: 'Waveform (RGB)' },
  { kind: 'waveform-luma', label: 'Waveform (Luma)' },
];

const VECTOR_SIZE = 256;
const HISTOGRAM_HEIGHT = 160;
const PARADE_GAP = 6;
const GRID = 'rgb(255 255 255 / 22%)';
const TEXT = 'rgb(255 255 255 / 55%)';

/** How bright a point is for `count` pixels; `k` sets how many make it glow fully. */
const glow = (count: number, k: number) => 1 - Math.exp(-count * k);

type Rgb = readonly [number, number, number];

const TRACE: Record<Exclude<Channel, 'luma'>, Rgb> = {
  0: [255, 60, 60],
  1: [60, 255, 90],
  2: [80, 120, 255],
};
const LUMA_TRACE: Rgb = [200, 255, 200];

/** Adds a channel's waveform to `image`, starting at column `left`. */
function addWaveform(
  image: ImageData,
  sample: FrameSample,
  channel: Channel,
  columns: number,
  left: number,
  color: Rgb,
) {
  const counts = waveformCounts(sample, channel, columns);
  // A column's pixels piling into a few levels should glow; stray ones stay faint.
  const k = 1 / Math.max(1, (0.02 * sample.width * sample.height) / columns);
  const { data, width } = image;
  for (let row = 0; row < LEVELS; row++) {
    for (let x = 0; x < columns; x++) {
      const count = counts[row * columns + x] ?? 0;
      if (!count) continue;
      const g = glow(count, k);
      const at = (row * width + left + x) * 4;
      for (let c = 0; c < 3; c++) data[at + c] = (data[at + c] ?? 0) + (color[c] ?? 0) * g;
      data[at + 3] = 255;
    }
  }
}

function levelLines(ctx: CanvasRenderingContext2D, left: number, width: number, labels: boolean) {
  ctx.strokeStyle = GRID;
  ctx.fillStyle = TEXT;
  ctx.font = '9px sans-serif';
  ctx.lineWidth = 1;
  for (const percent of [0, 25, 50, 75, 100]) {
    const y = Math.round((LEVELS - 1) * (1 - percent / 100)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + width, y);
    ctx.stroke();
    if (labels) ctx.fillText(String(percent), left + 2, Math.max(9, y - 2));
  }
}

function blank(ctx: CanvasRenderingContext2D, width: number, height: number): ImageData {
  ctx.canvas.width = width;
  ctx.canvas.height = height;
  const image = ctx.createImageData(width, height);
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
  return image;
}

function drawWaveform(ctx: CanvasRenderingContext2D, sample: FrameSample, rgb: boolean) {
  const image = blank(ctx, sample.width, LEVELS);
  if (rgb)
    for (const c of [0, 1, 2] as const) addWaveform(image, sample, c, sample.width, 0, TRACE[c]);
  else addWaveform(image, sample, 'luma', sample.width, 0, LUMA_TRACE);
  ctx.putImageData(image, 0, 0);
  levelLines(ctx, 0, sample.width, true);
}

function drawParade(ctx: CanvasRenderingContext2D, sample: FrameSample) {
  const columns = Math.ceil(sample.width / 2);
  const image = blank(ctx, columns * 3 + PARADE_GAP * 2, LEVELS);
  for (const c of [0, 1, 2] as const)
    addWaveform(image, sample, c, columns, c * (columns + PARADE_GAP), TRACE[c]);
  ctx.putImageData(image, 0, 0);
  for (const c of [0, 1, 2]) levelLines(ctx, c * (columns + PARADE_GAP), columns, c === 0);
}

function drawVectorscope(ctx: CanvasRenderingContext2D, sample: FrameSample) {
  const size = VECTOR_SIZE;
  const image = blank(ctx, size, size);
  const { counts, colors } = vectorCounts(sample, size);
  const k = 1 / Math.max(1, (sample.width * sample.height) / 20000);
  const { data } = image;
  for (let i = 0; i < size * size; i++) {
    const count = counts[i] ?? 0;
    if (!count) continue;
    const g = glow(count, k);
    // Each point in the average colour of its pixels, lifted so dark ones still show.
    for (let c = 0; c < 3; c++) {
      const mean = (colors[i * 3 + c] ?? 0) / count;
      data[i * 4 + c] = (0.35 + 0.65 * mean) * 255 * g;
    }
  }
  ctx.putImageData(image, 0, 0);

  const centre = size / 2;
  const radius = size * 0.45;
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(centre, centre, radius, 0, Math.PI * 2);
  ctx.moveTo(centre - 6, centre);
  ctx.lineTo(centre + 6, centre);
  ctx.moveTo(centre, centre - 6);
  ctx.lineTo(centre, centre + 6);
  ctx.stroke();
  // The skin tone line, where faces of every complexion fall.
  const skin = (123 * Math.PI) / 180;
  ctx.beginPath();
  ctx.moveTo(centre, centre);
  ctx.lineTo(centre + Math.cos(skin) * radius, centre - Math.sin(skin) * radius);
  ctx.stroke();
  ctx.fillStyle = TEXT;
  ctx.font = '9px sans-serif';
  for (const target of VECTOR_TARGETS) {
    const [x, y] = vectorPosition(...target.rgb, size);
    ctx.strokeRect(x - 5, y - 5, 10, 10);
    const out = Math.hypot(x - centre, y - centre) || 1;
    ctx.fillText(
      target.label,
      x + ((x - centre) / out) * 14 - 5,
      y + ((y - centre) / out) * 14 + 3,
    );
  }
}

function drawHistogram(ctx: CanvasRenderingContext2D, sample: FrameSample) {
  const height = HISTOGRAM_HEIGHT;
  const image = blank(ctx, LEVELS, height);
  const h = histogramCounts(sample);
  const channels: [Uint32Array, Rgb][] = [
    [h.red, TRACE[0]],
    [h.green, TRACE[1]],
    [h.blue, TRACE[2]],
  ];
  // The ends often hold a pile of clipped pixels; scaling to them would flatten the rest.
  let peak = 1;
  for (const [bins] of channels)
    for (let i = 1; i < LEVELS - 1; i++) peak = Math.max(peak, bins[i] ?? 0);
  const { data } = image;
  for (const [bins, color] of channels) {
    for (let x = 0; x < LEVELS; x++) {
      const bar = Math.min(height, Math.round(Math.sqrt((bins[x] ?? 0) / peak) * height));
      for (let y = height - bar; y < height; y++) {
        const at = (y * LEVELS + x) * 4;
        for (let c = 0; c < 3; c++) data[at + c] = (data[at + c] ?? 0) + (color[c] ?? 0) * 0.7;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  for (const quarter of [1, 2, 3]) {
    const x = Math.round(((LEVELS - 1) * quarter) / 4) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
}

/** Draws a scope of the frame onto the canvas, sizing the canvas to the scope. */
export function drawScope(ctx: CanvasRenderingContext2D, kind: ScopeKind, sample: FrameSample) {
  switch (kind) {
    case 'waveform-luma':
      drawWaveform(ctx, sample, false);
      break;
    case 'waveform-rgb':
      drawWaveform(ctx, sample, true);
      break;
    case 'parade':
      drawParade(ctx, sample);
      break;
    case 'vectorscope':
      drawVectorscope(ctx, sample);
      break;
    case 'histogram':
      drawHistogram(ctx, sample);
      break;
  }
}
