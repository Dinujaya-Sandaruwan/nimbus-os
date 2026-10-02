/**
 * Where a track's transitions play. A transition at a clip's start mixes
 * in from the clip that ends right there, or fades the clip in when
 * there's a gap; one at a clip's end fades it out unless the next clip
 * starts there with a transition of its own. Spans are kept inside the
 * clips they join, however the clips have been trimmed since.
 */
import { clipEnd } from './lookup';
import type { Clip, Id, Track, Transition } from './types';

export interface TransitionSpan {
  transition: Transition;
  /** The clip holding it, and at which end. */
  clipId: Id;
  side: 'in' | 'out';
  /** The clip going out and the one coming in; null on a one-sided transition. */
  from: Clip | null;
  to: Clip | null;
  /** The frame the clips meet at (a one-sided transition's clip edge). */
  cut: number;
  /** First frame, and the frame after the last. */
  start: number;
  end: number;
}

function clampSpan(start: number, end: number, min: number, max: number): [number, number] {
  const s = Math.max(min, start);
  return [s, Math.max(s, Math.min(max, end))];
}

/** Every transition on the track, in time order; ones with no length left are dropped. */
export function transitionSpans(track: Track): TransitionSpan[] {
  const spans: TransitionSpan[] = [];
  const { clips } = track;
  clips.forEach((clip, i) => {
    const before = clips[i - 1];
    const after = clips[i + 1];
    const joined = before && clipEnd(before) === clip.start ? before : null;
    const into = clip.transitionIn;
    if (into) {
      if (joined) {
        const from = clip.start - into.offset;
        const [start, end] = clampSpan(from, from + into.duration, joined.start, clipEnd(clip));
        spans.push({
          transition: into,
          clipId: clip.id,
          side: 'in',
          from: joined,
          to: clip,
          cut: clip.start,
          start,
          end,
        });
      } else {
        const [start, end] = clampSpan(
          clip.start,
          clip.start + into.duration,
          clip.start,
          clipEnd(clip),
        );
        spans.push({
          transition: into,
          clipId: clip.id,
          side: 'in',
          from: null,
          to: clip,
          cut: clip.start,
          start,
          end,
        });
      }
    }
    const out = clip.transitionOut;
    const next = after?.start === clipEnd(clip) ? after : null;
    if (out && !next?.transitionIn) {
      const cut = clipEnd(clip);
      const [start, end] = clampSpan(cut - out.duration, cut, clip.start, cut);
      spans.push({
        transition: out,
        clipId: clip.id,
        side: 'out',
        from: clip,
        to: null,
        cut,
        start,
        end,
      });
    }
  });
  return spans.filter((span) => span.end > span.start);
}

/** The transition playing on the track at `frame`, if any. */
export function transitionAt(track: Track, frame: number): TransitionSpan | null {
  return transitionSpans(track).find((s) => s.start <= frame && frame < s.end) ?? null;
}

/**
 * How far through its span a frame is, 0 to 1, measured at the middle of
 * the frame so a transition's first and last frames mirror each other.
 */
export function transitionProgress(
  span: Pick<TransitionSpan, 'start' | 'end'>,
  frame: number,
): number {
  const length = span.end - span.start;
  return Math.min(1, Math.max(0, (frame - span.start + 0.5) / length));
}
