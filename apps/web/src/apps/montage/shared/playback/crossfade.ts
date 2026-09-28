/**
 * How audio transitions shape a clip's sound: how far it plays on past its
 * edges into the clip it crossfades with (reading its source's handles),
 * and the gain the transitions give it at each moment. One-sided
 * transitions fade the clip in from or out to silence.
 */
import { clipEnd } from '../model/lookup';
import type { TransitionSpan } from '../model/transitions';
import type { Clip } from '../model/types';
import { framesToSeconds, type FrameRate } from '../time';
import { transitionDef } from '../transitions/registry';

export interface ClipFade {
  /** Seconds the clip wants to start early and end late, to cover its transitions. */
  lead: number;
  tail: number;
  /** Linear gain from transitions at `time` seconds on the top sequence; 1 outside them. */
  gainAt: (time: number) => number;
}

interface Shape {
  start: number;
  end: number;
  /** 0 for the clip going out, 1 for the one coming in. */
  side: 0 | 1;
  gains: (progress: number) => readonly [number, number];
}

/** `offset` is the top-sequence seconds at the clip's sequence's time 0. */
export function clipFade(
  spans: readonly TransitionSpan[],
  clip: Clip,
  rate: FrameRate,
  offset: number,
): ClipFade {
  let lead = 0;
  let tail = 0;
  const shapes: Shape[] = [];
  for (const span of spans) {
    const side = span.from?.id === clip.id ? 0 : span.to?.id === clip.id ? 1 : null;
    const gains = transitionDef(span.transition.type)?.gains;
    if (side === null || !gains) continue;
    lead = Math.max(lead, clip.start - span.start);
    tail = Math.max(tail, span.end - clipEnd(clip));
    shapes.push({
      start: offset + framesToSeconds(span.start, rate),
      end: offset + framesToSeconds(span.end, rate),
      side,
      gains,
    });
  }
  return {
    lead: framesToSeconds(lead, rate),
    tail: framesToSeconds(tail, rate),
    gainAt: (time) =>
      shapes.reduce((gain, s) => {
        if (time < s.start || time >= s.end) return gain;
        return gain * s.gains((time - s.start) / (s.end - s.start))[s.side];
      }, 1),
  };
}

/**
 * Stretches a stretch of audio by up to `lead` and `tail` seconds as far as
 * its source has material, returning its new ends and where it reads from
 * (for reversed clips, the source time at its end).
 */
export function extendIntoHandles(
  stretch: { start: number; end: number; sourceIn: number; speed: number; reversed: boolean },
  lead: number,
  tail: number,
  bounds: { low: number; high: number },
): { start: number; end: number; sourceIn: number } {
  const { start, end, sourceIn, speed } = stretch;
  const span = (end - start) * speed;
  // Source seconds available before the first sound and after the last.
  const before = stretch.reversed ? bounds.high - (sourceIn + span) : sourceIn - bounds.low;
  const after = stretch.reversed ? sourceIn - bounds.low : bounds.high - (sourceIn + span);
  const early = Math.max(0, Math.min(lead, before / speed));
  const late = Math.max(0, Math.min(tail, after / speed));
  return {
    start: start - early,
    end: end + late,
    sourceIn: stretch.reversed ? sourceIn - late * speed : sourceIn - early * speed,
  };
}
