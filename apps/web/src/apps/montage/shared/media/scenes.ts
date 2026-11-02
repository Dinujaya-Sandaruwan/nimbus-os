/**
 * Scene Edit Detection: where a video cuts from one shot to the next.
 * Each frame is read small and summed up as its colour histograms; a
 * frame whose colours differ far more from the one before than the frames
 * just before it did from theirs starts a new scene. Comparing with the
 * recent run keeps fast motion and camera flashes from counting as cuts.
 */
import { CanvasSink } from 'mediabunny';

import { getInput } from './input';

/** Histogram bins per colour channel. */
const BINS = 16;
/** How wide frames are read for comparing. */
const WIDTH = 64;
/** A cut changes at least this much of the picture's colour (0 to 1). */
const MIN_DIFFERENCE = 0.3;
/** …and this many times more than the frames before it changed on average. */
const FACTOR = 3;
/** How many frames before make up that average. */
const WINDOW = 8;
/** Scenes shorter than this, in seconds, are taken as flashes and merged. */
const MIN_SCENE = 0.5;

/**
 * A frame's red, green and blue histograms, each summing to 1. Each value is
 * shared between the two bins nearest it, so a picture fading a level or two
 * moves a level or two's worth of the histogram. With hard bins, one flat
 * colour crossing a bin's edge would read as the whole picture changing.
 */
export function signature(pixels: Uint8ClampedArray): Float32Array {
  const bins = new Float32Array(BINS * 3);
  const count = Math.floor(pixels.length / 4);
  if (!count) return bins;
  const put = (bin: number, mass: number) => {
    bins[bin] = (bins[bin] ?? 0) + mass;
  };
  const add = (base: number, value: number) => {
    const at = (value / 256) * BINS - 0.5;
    const low = Math.floor(at);
    const share = at - low;
    put(base + Math.max(0, low), 1 - share);
    put(base + Math.min(BINS - 1, low + 1), share);
  };
  for (let i = 0; i < count * 4; i += 4) {
    add(0, pixels[i] ?? 0);
    add(BINS, pixels[i + 1] ?? 0);
    add(BINS * 2, pixels[i + 2] ?? 0);
  }
  for (let i = 0; i < bins.length; i++) bins[i] = (bins[i] ?? 0) / count;
  return bins;
}

/** How much of the colour moved between two frames: 0 the same, 1 nothing shared. */
export function difference(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs((a[i] ?? 0) - (b[i] ?? 0));
  return sum / 6;
}

export interface FrameChange {
  /** When the frame starts, in seconds of the file. */
  time: number;
  /** Its difference from the frame before. */
  change: number;
}

/** The times new scenes start at, from each frame's change from the one before. */
export function findCuts(frames: readonly FrameChange[]): number[] {
  const cuts: number[] = [];
  let last = -Infinity;
  frames.forEach(({ time, change }, i) => {
    const before = frames.slice(Math.max(0, i - WINDOW), i);
    // The first frame has nothing to be judged against.
    if (!before.length) return;
    const usual = before.reduce((sum, f) => sum + f.change, 0) / before.length;
    if (change < MIN_DIFFERENCE || change < usual * FACTOR) return;
    if (time - last < MIN_SCENE) return;
    cuts.push(time);
    last = time;
  });
  return cuts;
}

export interface DetectOptions {
  /** Told how far through it is, 0 to 1. */
  onProgress?: (done: number) => void;
  signal?: AbortSignal;
}

/**
 * The times scenes start in the video at `path` between `from` and `to`
 * seconds, not counting `from` itself. Rejects with an AbortError when
 * `signal` aborts.
 */
export async function detectScenes(
  path: string,
  from: number,
  to: number,
  { onProgress, signal }: DetectOptions = {},
): Promise<number[]> {
  const track = await (await getInput(path)).getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return [];
  const height = Math.max(
    1,
    Math.round((WIDTH * (await track.getDisplayHeight())) / (await track.getDisplayWidth())),
  );
  const sink = new CanvasSink(track, { width: WIDTH, height, fit: 'fill', poolSize: 2 });
  const frames: FrameChange[] = [];
  let previous: Float32Array | null = null;
  for await (const { canvas, timestamp } of sink.canvases(from, to)) {
    signal?.throwIfAborted();
    // Each branch picks its own getContext overload; the union has none for '2d'.
    const context =
      canvas instanceof OffscreenCanvas ? canvas.getContext('2d') : canvas.getContext('2d');
    if (!context) continue;
    const current = signature(context.getImageData(0, 0, WIDTH, height).data);
    if (previous) frames.push({ time: timestamp, change: difference(previous, current) });
    previous = current;
    onProgress?.(Math.min(1, (timestamp - from) / Math.max(1e-6, to - from)));
  }
  onProgress?.(1);
  return findCuts(frames).filter((time) => time > from && time < to);
}
