import type { Stage } from './stage';

const SAMPLE_FRAMES = 90;
/** Frames enough to tell when they are far too slow, at least twice the target. */
const QUICK_FRAMES = 20;
const TARGET_MS = 1000 / 45;
const STEP = 0.25;
/** Moving frames slower than this at the lowest ratio, about 20 fps, are too slow for the tier. */
export const SLOW_MS = 50;
/** Seconds of moving frames each look of the watch takes, once settled. */
const WATCH_SECONDS = 2.5;
const WATCH_FRAMES = 10;

export interface GovernorOptions {
  /** The room has nothing new to show (a move waiting for its shaders): frames do not count. */
  paused?: () => boolean;
  /**
   * Moving frames take a median of `median` ms, over SLOW_MS, with the ratio
   * already at the tier's lowest: the tier itself is too much. Called once
   * as the governor settles, then for each later stretch of moving frames
   * (WATCH_SECONDS of them) that is as slow.
   */
  onSlow?: (median: number) => void;
  /** It has decided on a ratio, the lowest it may use if frames are still slow there. */
  onSettled?: () => void;
}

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
 * GPU is left to the compile. With `onSlow` it then keeps watching the
 * frames the visitor's moves draw, without drawing any itself, and still
 * lowers the ratio, or reports, when they turn out too slow.
 */
export function startFrameGovernor(
  stage: Stage,
  { paused = () => false, onSlow, onSettled }: GovernorOptions = {},
): () => void {
  const samples: number[] = [];
  let settled = false;
  let skip = 20; // shader warm-up frames
  /** Seconds of frames the watch has gathered. */
  let watched = 0;

  const median = (): number => {
    samples.sort((a, b) => a - b);
    return samples[Math.floor(samples.length / 2)] ?? 0;
  };

  /** Lowers the ratio towards what `slow` ms frames suggest; false when it is at the floor. */
  const stepDown = (slow: number): boolean => {
    const min = stage.quality.minPixelRatio;
    // Not remembered between steps: the room may have lowered it since.
    const ratio = stage.motionPixelRatio;
    if (ratio - STEP < min - 0.001) return false;
    const suggested = Math.round((ratio * Math.sqrt(TARGET_MS / slow)) / STEP) * STEP;
    stage.setMotionPixelRatio(Math.max(min, Math.min(ratio - STEP, suggested)));
    return true;
  };

  /** After settling: the visitor's own moves, judged a few seconds of them at a time. */
  const watch = (dt: number): void => {
    samples.push(dt * 1000);
    watched += dt;
    if (watched < WATCH_SECONDS || samples.length < WATCH_FRAMES) return;
    const slow = median();
    samples.length = 0;
    watched = 0;
    if (slow > SLOW_MS && !stepDown(slow)) onSlow?.(slow);
  };

  const unsubscribe = stage.onFrame((dt, _elapsed, { continuous }) => {
    if (paused()) return undefined;
    if (settled) {
      if (continuous) watch(dt);
      return undefined;
    }
    if (!continuous) return true;
    if (skip > 0) {
      skip -= 1;
      return true;
    }
    samples.push(dt * 1000);
    if (samples.length < QUICK_FRAMES) return true;
    const slow = median();
    // Far too slow is clear in a few frames; anything close takes a longer look.
    if (samples.length < SAMPLE_FRAMES && slow < TARGET_MS * 2) return true;
    samples.length = 0;

    if (slow > TARGET_MS && stepDown(slow)) {
      skip = 10;
      return true;
    }
    settled = true;
    onSettled?.();
    if (!onSlow) unsubscribe();
    else if (slow > SLOW_MS) onSlow(slow);
    return undefined;
  });

  return unsubscribe;
}
