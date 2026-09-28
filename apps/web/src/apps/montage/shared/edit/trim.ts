/**
 * The trimming tools. Each takes the clips to trim (a clip and, with
 * linked selection, its linked clips), which edge, and how many frames to
 * move it; the move is cut down to what every clip allows, and the
 * result says how far it went.
 *
 * - Trim (Selection tool): moves the edge, leaving neighbours alone.
 * - Ripple: moves the edge and everything after it along, no gaps left.
 * - Rolling: moves the cut between a clip and its neighbour.
 * - Slip: shows a different part of the source in the same place.
 * - Slide: moves the clip, trimming the neighbours on either side.
 * - Rate Stretch: changes the clip's length by changing its speed.
 */
import { clipEnd, findClip, type ClipRef } from '../model/lookup';
import type { Clip, Id, Project, Sequence, Track } from '../model/types';
import { framesToSeconds } from '../time';
import { sourceRoom, trimHead, trimRoom, trimTail } from './cut';
import { mapTracks, roomBefore, shiftFrom, updateClips } from './sequence';

export type Edge = 'start' | 'end';

export interface TrimResult {
  sequence: Sequence;
  /** How far the edit went after limits. */
  frames: number;
}

/** The clips among `ids` on unlocked tracks. */
function unlockedRefs(sequence: Sequence, ids: readonly Id[]): ClipRef[] {
  return ids
    .map((id) => findClip(sequence, id))
    .filter((ref): ref is ClipRef => ref !== null && !ref.track.locked);
}

function previousClip(track: Track, clip: Clip): Clip | null {
  const index = track.clips.findIndex((c) => c.id === clip.id);
  return track.clips[index - 1] ?? null;
}

function nextClip(track: Track, clip: Clip): Clip | null {
  const index = track.clips.findIndex((c) => c.id === clip.id);
  return track.clips[index + 1] ?? null;
}

/** Clamps `frames` into [min, max], preferring 0 if the range is empty. */
function clamp(frames: number, min: number, max: number): number {
  if (min > max) return 0;
  return Math.max(min, Math.min(max, frames));
}

/** The range of moves every one of `items` allows. */
function bounds<T>(items: readonly T[], limit: (item: T) => [number, number]): [number, number] {
  let min = -Infinity;
  let max = Infinity;
  for (const item of items) {
    const [lo, hi] = limit(item);
    min = Math.max(min, lo);
    max = Math.min(max, hi);
  }
  return [min, max];
}

/** Trim: moves the clips' `edge` by `frames`, up to their neighbours and the ends of their source. */
export function trimClips(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
  edge: Edge,
  frames: number,
): TrimResult {
  const refs = unlockedRefs(sequence, ids);
  const [min, max] = bounds(refs, ({ track, clip }) => {
    const room = trimRoom(project, sequence, clip);
    if (edge === 'start') {
      const previous = previousClip(track, clip);
      const before = clip.start - (previous ? clipEnd(previous) : 0);
      return [-Math.min(room.head, before), clip.duration - 1];
    }
    const next = nextClip(track, clip);
    const after = next ? next.start - clipEnd(clip) : Infinity;
    return [-(clip.duration - 1), Math.min(room.tail, after)];
  });
  const moved = clamp(frames, min, max);
  if (!moved || !refs.length) return { sequence, frames: 0 };
  const next = updateClips(
    sequence,
    refs.map((ref) => ref.clip.id),
    (clip) =>
      edge === 'start' ? trimHead(clip, moved, sequence) : trimTail(clip, -moved, sequence),
  );
  return { sequence: next, frames: moved };
}

/**
 * Ripple: changes the clips' length at `edge` and moves what comes after
 * them along, on their tracks and sync-locked ones. The clips keep their
 * start; `frames` is how far the edge would move on its own.
 */
export function rippleTrim(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
  edge: Edge,
  frames: number,
): TrimResult {
  const refs = unlockedRefs(sequence, ids);
  const first = refs[0];
  if (!first) return { sequence, frames: 0 };
  const trimmed = new Set(refs.map((ref) => ref.track.id));
  const at = clipEnd(first.clip);
  const involved = (track: Track) => !track.locked && (track.syncLock || trimmed.has(track.id));
  // How much shorter the clips can get before a sync-locked track blocks the ripple.
  const others = [...sequence.videoTracks, ...sequence.audioTracks].filter(
    (track) => involved(track) && !trimmed.has(track.id),
  );
  const shrink = Math.min(...others.map((track) => roomBefore(track, at)));
  const [min, max] = bounds(refs, ({ clip }) => {
    const room = trimRoom(project, sequence, clip);
    const shortest = Math.min(clip.duration - 1, shrink);
    return edge === 'start' ? [-room.head, shortest] : [-shortest, room.tail];
  });
  const moved = clamp(frames, min, max);
  if (!moved) return { sequence, frames: 0 };
  // Positive `change` lengthens the clips.
  const change = edge === 'start' ? -moved : moved;
  const ends = new Map(refs.map((ref) => [ref.track.id, clipEnd(ref.clip)]));
  const trimmedClips = new Set(refs.map((ref) => ref.clip.id));
  const next = mapTracks(sequence, (track) => {
    if (!involved(track)) return track;
    const shifted = shiftFrom(track, ends.get(track.id) ?? at, change);
    if (!trimmed.has(track.id)) return shifted;
    const clips = shifted.clips.map((clip) => {
      if (!trimmedClips.has(clip.id)) return clip;
      if (edge === 'end') return trimTail(clip, -moved, sequence);
      return { ...trimHead(clip, moved, sequence), start: clip.start };
    });
    return { ...shifted, clips };
  });
  return { sequence: next, frames: moved };
}

/**
 * Rolling: moves the cut at the clips' `edge` by `frames`, lengthening the
 * clip on one side as much as it shortens the other. An edge with no clip
 * against it trims like the Selection tool.
 */
export function rollEdit(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
  edge: Edge,
  frames: number,
): TrimResult {
  const refs = unlockedRefs(sequence, ids);
  const pairs = refs.map(({ track, clip }) => {
    const other = edge === 'end' ? nextClip(track, clip) : previousClip(track, clip);
    const touching =
      other && (edge === 'end' ? other.start === clipEnd(clip) : clipEnd(other) === clip.start);
    const left = edge === 'end' ? clip : touching ? other : null;
    const right = edge === 'start' ? clip : touching ? other : null;
    return { track, clip, left, right };
  });
  const [min, max] = bounds(pairs, ({ track, clip, left, right }) => {
    let lo = -Infinity;
    let hi = Infinity;
    if (left) {
      lo = Math.max(lo, -(left.duration - 1));
      hi = Math.min(hi, trimRoom(project, sequence, left).tail);
    } else {
      const previous = previousClip(track, clip);
      lo = Math.max(lo, -(clip.start - (previous ? clipEnd(previous) : 0)));
    }
    if (right) {
      hi = Math.min(hi, right.duration - 1);
      lo = Math.max(lo, -trimRoom(project, sequence, right).head);
    } else {
      const following = nextClip(track, clip);
      hi = Math.min(hi, following ? following.start - clipEnd(clip) : Infinity);
    }
    return [lo, hi];
  });
  const moved = clamp(frames, min, max);
  if (!moved || !pairs.length) return { sequence, frames: 0 };
  const lefts = new Set(pairs.flatMap((p) => (p.left ? [p.left.id] : [])));
  const rights = new Set(pairs.flatMap((p) => (p.right ? [p.right.id] : [])));
  const next = updateClips(sequence, [...lefts, ...rights], (clip) => {
    let result = clip;
    if (lefts.has(clip.id)) result = trimTail(result, -moved, sequence);
    if (rights.has(clip.id)) result = trimHead(result, moved, sequence);
    return result;
  });
  return { sequence: next, frames: moved };
}

/** Slip: shows the part of the source `frames` later (earlier if negative), in the same place. */
export function slipClips(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
  frames: number,
): TrimResult {
  const refs = unlockedRefs(sequence, ids);
  const [min, max] = bounds(refs, ({ clip }) => {
    const room = sourceRoom(project, sequence, clip);
    return [-room.before, room.after];
  });
  const moved = clamp(frames, min, max);
  if (!moved || !refs.length) return { sequence, frames: 0 };
  const next = updateClips(
    sequence,
    refs.map((ref) => ref.clip.id),
    (clip) => ({
      ...clip,
      sourceIn: clip.sourceIn + framesToSeconds(moved, sequence.rate) * clip.speed,
    }),
  );
  return { sequence: next, frames: moved };
}

/**
 * Slide: moves the clips by `frames`, trimming the clip before and the
 * clip after so the track stays as it was around them.
 */
export function slideClips(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
  frames: number,
): TrimResult {
  const refs = unlockedRefs(sequence, ids);
  const sides = refs.map(({ track, clip }) => {
    const previous = previousClip(track, clip);
    const following = nextClip(track, clip);
    return {
      clip,
      previous,
      following,
      before: previous && clipEnd(previous) === clip.start ? previous : null,
      after: following?.start === clipEnd(clip) ? following : null,
    };
  });
  let min = -Infinity;
  let max = Infinity;
  for (const { clip, previous, following, before, after } of sides) {
    if (before) {
      min = Math.max(min, -(before.duration - 1));
      max = Math.min(max, trimRoom(project, sequence, before).tail);
    } else {
      min = Math.max(min, -(clip.start - (previous ? clipEnd(previous) : 0)));
    }
    if (after) {
      max = Math.min(max, after.duration - 1);
      min = Math.max(min, -trimRoom(project, sequence, after).head);
    } else if (following) {
      max = Math.min(max, following.start - clipEnd(clip));
    }
  }
  const moved = clamp(frames, min, max);
  if (!moved || !sides.length) return { sequence, frames: 0 };
  const slid = new Set(sides.map((s) => s.clip.id));
  const befores = new Set(sides.flatMap((s) => (s.before ? [s.before.id] : [])));
  const afters = new Set(sides.flatMap((s) => (s.after ? [s.after.id] : [])));
  const next = updateClips(sequence, [...slid, ...befores, ...afters], (clip) => {
    if (slid.has(clip.id)) return { ...clip, start: clip.start + moved };
    if (befores.has(clip.id)) return trimTail(clip, -moved, sequence);
    return trimHead(clip, moved, sequence);
  });
  return { sequence: next, frames: moved };
}

/**
 * Rate Stretch: drags the clips' `edge` by `frames`, changing their speed
 * so they still show the same part of the source.
 */
export function rateStretch(
  sequence: Sequence,
  ids: readonly Id[],
  edge: Edge,
  frames: number,
): TrimResult {
  const refs = unlockedRefs(sequence, ids);
  const [min, max] = bounds(refs, ({ track, clip }) => {
    if (edge === 'start') {
      const previous = previousClip(track, clip);
      return [-(clip.start - (previous ? clipEnd(previous) : 0)), clip.duration - 1];
    }
    const following = nextClip(track, clip);
    return [-(clip.duration - 1), following ? following.start - clipEnd(clip) : Infinity];
  });
  const moved = clamp(frames, min, max);
  if (!moved || !refs.length) return { sequence, frames: 0 };
  const next = updateClips(
    sequence,
    refs.map((ref) => ref.clip.id),
    (clip) => {
      const duration = edge === 'start' ? clip.duration - moved : clip.duration + moved;
      return {
        ...clip,
        start: edge === 'start' ? clip.start + moved : clip.start,
        duration,
        speed: (clip.speed * clip.duration) / duration,
      };
    },
  );
  return { sequence: next, frames: moved };
}
