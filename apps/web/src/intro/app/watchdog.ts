import { startFrameGovernor } from '@/intro/shared/render/governor';
import { stepDownTo, tierBelow } from '@/intro/shared/render/quality';
import type { Stage } from '@/intro/shared/render/stage';

/** Moving frames slower than this on the lowest tier, at its lowest ratio, leave the room unusable. */
const HOPELESS_MS = 150;
/** How often a step down waiting for the room to rest looks again, in ms. */
const RECHECK_MS = 250;

interface WatchOptions {
  /** The room has nothing new to show (a move waiting for its shaders). */
  paused: () => boolean;
  /** Nothing is moving or about to: the tier can change without a hitch being seen. */
  resting: () => boolean;
  /** The governor has settled on a pixel ratio. */
  onSettled?: () => void;
  /** Even the lowest tier is far too slow. */
  onHopeless?: (median: number) => void;
}

/**
 * Runs the frame governor and, when even its lowest pixel ratio leaves
 * moving frames slower than ~20 fps, steps the room down a tier live, once
 * it rests: nothing recompiles, only targets, passes and shadow maps are
 * rebuilt, and later visits on this GPU start on the lower tier. It never
 * steps back up. Below low there is nothing left to drop, and frames still
 * slower than HOPELESS_MS are reported instead. Returns a stop function.
 */
export function watchFrames(
  stage: Stage,
  { paused, resting, onSettled, onHopeless }: WatchOptions,
) {
  let timer = 0;
  let stopGovernor = start();

  function start(): () => void {
    return startFrameGovernor(stage, { paused, onSettled, onSlow });
  }

  function onSlow(median: number): void {
    const below = tierBelow(stage.quality.tier);
    if (!below) {
      if (median > HOPELESS_MS) onHopeless?.(median);
      return;
    }
    if (timer) return;
    // Out of the frame the governor is in, and then only once the room rests.
    const apply = (): void => {
      if (!resting()) {
        timer = window.setTimeout(apply, RECHECK_MS);
        return;
      }
      timer = 0;
      stopGovernor();
      stage.setQuality(stepDownTo(stage.renderer, below));
      // A fresh look at the new tier, from the ratio moving frames have now.
      stopGovernor = start();
    };
    timer = window.setTimeout(apply, 0);
  }

  return (): void => {
    window.clearTimeout(timer);
    stopGovernor();
  };
}
