import type { Stage } from './stage';

const SAMPLE_FRAMES = 90;
/** Frames enough to tell when they are far too slow, at least twice the target. */
const QUICK_FRAMES = 20;
const TARGET_MS = 1000 / 45;
const STEP = 0.25;

/**
 * Watches frame times after the room appears and lowers the pixel ratio
 * moving frames are drawn at while the median frame is slower than ~45 fps;
 * the room at rest is still drawn once at full resolution. Resolution is the
 * cheapest knob that does not change how the room looks. A slow median goes
 * straight to the ratio it suggests, as a frame's cost goes with its pixels,
 * rounded to whole steps and at least one step down; the next look checks it.
 * Until it has decided it keeps the loop drawing, as a room at rest would
 * otherwise give it no frame times; only frames drawn back to back count.
 * While `paused` says the room has nothing new to show (a move waiting for
 * its shaders), it neither keeps the loop drawing nor counts frames, so the
 * GPU is left to the compile.
 */
export function startFrameGovernor(
  stage: Stage,
  { paused = () => false }: { paused?: () => boolean } = {},
): () => void {
  const samples: number[] = [];
  let ratio = stage.motionPixelRatio;
  let settled = false;
  let skip = 20; // shader warm-up frames

  const unsubscribe = stage.onFrame((dt, _elapsed, { continuous }) => {
    if (settled || paused()) return undefined;
    if (!continuous) return true;
    if (skip > 0) {
      skip -= 1;
      return true;
    }
    samples.push(dt * 1000);
    if (samples.length < QUICK_FRAMES) return true;
    samples.sort((a, b) => a - b);
    const median = samples[Math.floor(samples.length / 2)] ?? 0;
    // Far too slow is clear in a few frames; anything close takes a longer look.
    if (samples.length < SAMPLE_FRAMES && median < TARGET_MS * 2) return true;
    samples.length = 0;

    const min = stage.quality.minPixelRatio;
    if (median > TARGET_MS && ratio - STEP >= min - 0.001) {
      const suggested = Math.round((ratio * Math.sqrt(TARGET_MS / median)) / STEP) * STEP;
      ratio = Math.max(min, Math.min(ratio - STEP, suggested));
      stage.setMotionPixelRatio(ratio);
      skip = 10;
      return true;
    }
    settled = true;
    unsubscribe();
    return undefined;
  });

  return unsubscribe;
}
