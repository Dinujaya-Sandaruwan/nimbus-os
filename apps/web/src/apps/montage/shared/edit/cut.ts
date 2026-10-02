/**
 * Cutting clips: trimming their ends, splitting them in two and clearing
 * a stretch of a track. Trims keep the pictures where they were on the
 * sequence; only the part of the source shown changes.
 */
import { newId } from '../model/create';
import { clipEnd, clipSourceSpan, getSource, sourceDuration, sourceStart } from '../model/lookup';
import type { Clip, Id, Project, Sequence, Track } from '../model/types';
import { framesToSeconds } from '../time';
import { withClips } from './sequence';

/** Source seconds that pass per sequence frame. */
function perFrame(clip: Clip, sequence: Sequence): number {
  return framesToSeconds(1, sequence.rate) * clip.speed;
}

/**
 * Moves the clip's first frame `frames` later (earlier if negative),
 * shortening (or lengthening) it at the head.
 */
export function trimHead(clip: Clip, frames: number, sequence: Sequence): Clip {
  if (!frames) return clip;
  return {
    ...clip,
    start: clip.start + frames,
    duration: clip.duration - frames,
    sourceIn: clip.reversed ? clip.sourceIn : clip.sourceIn + frames * perFrame(clip, sequence),
  };
}

/** Shortens the clip by `frames` at the tail (lengthens it if negative). */
export function trimTail(clip: Clip, frames: number, sequence: Sequence): Clip {
  if (!frames) return clip;
  return {
    ...clip,
    duration: clip.duration - frames,
    sourceIn: clip.reversed ? clip.sourceIn + frames * perFrame(clip, sequence) : clip.sourceIn,
  };
}

export type IdMap = (id: Id | null) => Id | null;

/**
 * Splits a clip at sequence frame `at` into the part before and the part
 * after, which gets a new id and its link id through `links`. Null if
 * `at` isn't inside the clip.
 */
export function splitClip(
  clip: Clip,
  at: number,
  sequence: Sequence,
  links: IdMap,
): [Clip, Clip] | null {
  if (at <= clip.start || at >= clipEnd(clip)) return null;
  const left = trimTail(clip, clipEnd(clip) - at, sequence);
  const right = trimHead(clip, at - clip.start, sequence);
  // The cut between the halves has no transition; each keeps the one at its outer end.
  return [
    { ...left, transitionOut: null },
    { ...right, id: newId(), linkId: links(clip.linkId), transitionIn: null },
  ];
}

/** The track with any clip crossing `at` split there. */
export function splitTrackAt(track: Track, at: number, sequence: Sequence, links: IdMap): Track {
  const index = track.clips.findIndex((clip) => clip.start < at && at < clipEnd(clip));
  const clip = track.clips[index];
  if (!clip) return track;
  const pieces = splitClip(clip, at, sequence, links);
  if (!pieces) return track;
  return withClips(track, [
    ...track.clips.slice(0, index),
    ...pieces,
    ...track.clips.slice(index + 1),
  ]);
}

/**
 * The track with nothing between `from` and `to`: clips inside are
 * removed, clips across the ends trimmed, and a clip across the whole
 * stretch split around it.
 */
export function clearRange(
  track: Track,
  from: number,
  to: number,
  sequence: Sequence,
  links: IdMap,
): Track {
  if (to <= from) return track;
  const clips: Clip[] = [];
  let changed = false;
  for (const clip of track.clips) {
    const end = clipEnd(clip);
    if (end <= from || clip.start >= to) {
      clips.push(clip);
      continue;
    }
    changed = true;
    if (clip.start >= from && end <= to) continue;
    if (clip.start < from && end > to) {
      const pieces = splitClip(clip, to, sequence, links);
      if (!pieces) continue;
      clips.push(trimTail(pieces[0], to - from, sequence), pieces[1]);
    } else if (clip.start < from) {
      clips.push(trimTail(clip, end - from, sequence));
    } else {
      clips.push(trimHead(clip, to - clip.start, sequence));
    }
  }
  return changed ? withClips(track, clips) : track;
}

/**
 * How many frames of unused source sit before and after the part a clip
 * shows. Stills, generated items and frozen frames never run out.
 */
export function sourceRoom(
  project: Project,
  sequence: Sequence,
  clip: Clip,
): { before: number; after: number } {
  const item = getSource(project, clip.sourceId);
  const step = perFrame(clip, sequence);
  if (!item || step <= 0) return { before: Infinity, after: Infinity };
  const start = sourceStart(item);
  const end = start + sourceDuration(item);
  const frames = (seconds: number) =>
    Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds / step + 1e-6)) : Infinity;
  return {
    before: frames(clip.sourceIn - start),
    after: frames(end - (clip.sourceIn + clipSourceSpan(clip, sequence))),
  };
}

/** How many frames each end of a clip can be dragged outwards before it runs out of source. */
export function trimRoom(
  project: Project,
  sequence: Sequence,
  clip: Clip,
): { head: number; tail: number } {
  const { before, after } = sourceRoom(project, sequence, clip);
  return clip.reversed ? { head: after, tail: before } : { head: before, tail: after };
}
