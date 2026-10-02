/**
 * Changing clips in place: linking and grouping, enabling, labels and
 * names, Speed/Duration, frame holds, and Replace With Clip.
 */
import { newId } from '../model/create';
import { clipEnd, clipSourceSpan, findClip, sourceTime, type ClipRef } from '../model/lookup';
import type { Clip, Id, Sequence, SourceItem } from '../model/types';
import type { LabelColor } from '../model/labels';
import { framesToSeconds } from '../time';
import { splitClip } from './cut';
import { insertSpace } from './place';
import { idRemapper, mapTracks, shiftFrom, updateClips, withClips } from './sequence';

/** Links the clips so they select, move and trim together. */
export function linkClips(sequence: Sequence, ids: readonly Id[]): Sequence {
  const linkId = newId();
  return updateClips(sequence, ids, (clip) => ({ ...clip, linkId }));
}

export function unlinkClips(sequence: Sequence, ids: readonly Id[]): Sequence {
  return updateClips(sequence, ids, (clip) => (clip.linkId ? { ...clip, linkId: null } : clip));
}

export function groupClips(sequence: Sequence, ids: readonly Id[]): Sequence {
  const groupId = newId();
  return updateClips(sequence, ids, (clip) => ({ ...clip, groupId }));
}

export function ungroupClips(sequence: Sequence, ids: readonly Id[]): Sequence {
  return updateClips(sequence, ids, (clip) => (clip.groupId ? { ...clip, groupId: null } : clip));
}

/** Turns the clips off if any is on, otherwise on. */
export function toggleEnabled(sequence: Sequence, ids: readonly Id[]): Sequence {
  const refs = ids.map((id) => findClip(sequence, id)).filter((ref) => ref !== null);
  const enabled = !refs.some((ref) => ref.clip.enabled);
  return updateClips(sequence, ids, (clip) => ({ ...clip, enabled }));
}

export function setClipLabel(sequence: Sequence, ids: readonly Id[], label: LabelColor): Sequence {
  return updateClips(sequence, ids, (clip) => ({ ...clip, label }));
}

export function renameClip(sequence: Sequence, id: Id, name: string): Sequence {
  return updateClips(sequence, [id], (clip) => ({ ...clip, name }));
}

export interface SpeedChange {
  /** 1 is normal speed. */
  speed: number;
  reversed: boolean;
  /** Move later clips to make or take up the room the new length needs. */
  ripple: boolean;
}

/**
 * Speed/Duration: plays the clips at a new speed, keeping the part of the
 * source they show; their length changes to suit. Without ripple a clip
 * can't grow past the next clip on its track.
 */
export function setSpeed(sequence: Sequence, ids: readonly Id[], change: SpeedChange): Sequence {
  let next = sequence;
  const refs = ids
    .map((id) => findClip(sequence, id))
    .filter((ref): ref is ClipRef => ref !== null && !ref.track.locked)
    .sort((a, b) => clipEnd(b.clip) - clipEnd(a.clip));
  for (const ref of refs) {
    const current = findClip(next, ref.clip.id);
    if (!current) continue;
    const { clip, track } = current;
    const span = clipSourceSpan(clip, next);
    const speed = Math.max(0.0001, change.speed);
    let duration = Math.max(1, Math.round(span / (framesToSeconds(1, next.rate) * speed)));
    if (clip.speed === 0) duration = clip.duration;
    if (change.ripple) {
      next = mapTracks(next, (t) =>
        t.id === track.id ? shiftFrom(t, clipEnd(clip), duration - clip.duration) : t,
      );
    } else {
      const following = track.clips[track.clips.indexOf(clip) + 1];
      if (following) duration = Math.min(duration, following.start - clip.start);
    }
    // Frozen frames keep still; only their length can change.
    next = updateClips(next, [clip.id], (c) => ({
      ...c,
      speed: clip.speed === 0 ? 0 : speed,
      reversed: change.reversed,
      duration,
    }));
  }
  return next;
}

/** Add Frame Hold: from `at` to its end the clip shows the frame at `at`, frozen. */
export function addFrameHold(sequence: Sequence, id: Id, at: number): Sequence {
  const ref = findClip(sequence, id);
  if (!ref || ref.track.locked) return sequence;
  const time = sourceTime(ref.clip, sequence, at);
  const freeze = (clip: Clip): Clip => ({ ...clip, sourceIn: time, speed: 0, reversed: false });
  if (at <= ref.clip.start) return updateClips(sequence, [id], freeze);
  const pieces = splitClip(ref.clip, at, sequence, idRemapper());
  if (!pieces) return sequence;
  return mapTracks(sequence, (track) =>
    track.id === ref.track.id
      ? withClips(track, [...track.clips.filter((c) => c.id !== id), pieces[0], freeze(pieces[1])])
      : track,
  );
}

/**
 * Insert Frame Hold Segment: cuts the clip at `at` and puts `length`
 * frames of that frame, frozen, in the cut, pushing the rest along.
 */
export function insertFrameHold(sequence: Sequence, id: Id, at: number, length: number): Sequence {
  const ref = findClip(sequence, id);
  if (!ref || ref.track.locked || at <= ref.clip.start || at >= clipEnd(ref.clip)) return sequence;
  const time = sourceTime(ref.clip, sequence, at);
  const opened = insertSpace(sequence, at, length, new Set([ref.track.id]));
  const hold: Clip = {
    ...ref.clip,
    id: newId(),
    linkId: null,
    start: at,
    duration: length,
    sourceIn: time,
    speed: 0,
    reversed: false,
  };
  return mapTracks(opened, (track) =>
    track.id === ref.track.id ? withClips(track, [...track.clips, hold]) : track,
  );
}

/**
 * Replace With Clip: the clip plays `item` instead, from `sourceIn`,
 * keeping its place, length and effects.
 */
export function replaceClip(
  sequence: Sequence,
  id: Id,
  item: SourceItem,
  sourceIn: number,
): Sequence {
  return updateClips(sequence, [id], (clip) => ({
    ...clip,
    sourceId: item.id,
    name: item.name,
    sourceIn,
    label: item.label,
  }));
}
