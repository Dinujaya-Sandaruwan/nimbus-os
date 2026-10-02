/**
 * The small immutable updates every edit is made of: replacing a sequence
 * in the project, a track in a sequence, the clips on a track. Each returns
 * what it was given when nothing changed, so undo only records real edits.
 */
import { newId } from '../model/create';
import { clipEnd } from '../model/lookup';
import type { Clip, Id, Project, Sequence, Track } from '../model/types';

export function putSequence(project: Project, sequence: Sequence): Project {
  if (project.items[sequence.id] === sequence) return project;
  return { ...project, items: { ...project.items, [sequence.id]: sequence } };
}

function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/** Applies `fn` to every track, video and audio. */
export function mapTracks(sequence: Sequence, fn: (track: Track) => Track): Sequence {
  const videoTracks = sequence.videoTracks.map(fn);
  const audioTracks = sequence.audioTracks.map(fn);
  if (sameList(videoTracks, sequence.videoTracks) && sameList(audioTracks, sequence.audioTracks))
    return sequence;
  return { ...sequence, videoTracks, audioTracks };
}

export function updateTrack(
  sequence: Sequence,
  trackId: Id,
  fn: (track: Track) => Track,
): Sequence {
  return mapTracks(sequence, (track) => (track.id === trackId ? fn(track) : track));
}

/** The track with these clips, sorted by start. */
export function withClips(track: Track, clips: readonly Clip[]): Track {
  if (sameList(clips, track.clips)) return track;
  return { ...track, clips: [...clips].sort((a, b) => a.start - b.start) };
}

/**
 * Applies `fn` to every clip on unlocked tracks; returning null removes
 * the clip.
 */
export function mapClips(
  sequence: Sequence,
  fn: (clip: Clip, track: Track) => Clip | null,
): Sequence {
  return mapTracks(sequence, (track) => {
    if (track.locked) return track;
    const clips: Clip[] = [];
    let changed = false;
    for (const clip of track.clips) {
      const next = fn(clip, track);
      if (next !== clip) changed = true;
      if (next) clips.push(next);
    }
    return changed ? withClips(track, clips) : track;
  });
}

export function updateClips(
  sequence: Sequence,
  ids: readonly Id[],
  fn: (clip: Clip) => Clip,
): Sequence {
  const set = new Set(ids);
  return mapClips(sequence, (clip) => (set.has(clip.id) ? fn(clip) : clip));
}

export function removeClips(sequence: Sequence, ids: readonly Id[]): Sequence {
  const set = new Set(ids);
  return mapClips(sequence, (clip) => (set.has(clip.id) ? null : clip));
}

/**
 * Gives the pieces of clips cut in one edit fresh link and group ids, the
 * same fresh id for every piece that shared an old one, so a cut video
 * and its audio stay linked to each other and not to the originals.
 */
export function idRemapper(): (id: Id | null) => Id | null {
  const ids = new Map<Id, Id>();
  return (id) => {
    if (id === null) return null;
    let fresh = ids.get(id);
    if (!fresh) {
      fresh = newId();
      ids.set(id, fresh);
    }
    return fresh;
  };
}

/** Whether nothing on the track covers any of [from, to). */
export function isEmpty(track: Track, from: number, to: number): boolean {
  return track.clips.every((clip) => clipEnd(clip) <= from || clip.start >= to);
}

/**
 * How many frames of empty track sit just before `at`, back to `limit`:
 * how far what starts at `at` could move left. 0 if a clip crosses `at`.
 */
export function roomBefore(track: Track, at: number, limit = 0): number {
  let edge = limit;
  for (const clip of track.clips) {
    if (clip.start >= at) break;
    if (clipEnd(clip) > at) return 0;
    edge = Math.max(edge, clipEnd(clip));
  }
  return Math.max(0, at - edge);
}

/** Moves every clip starting at or after `at` by `frames`. */
export function shiftFrom(track: Track, at: number, frames: number): Track {
  if (!frames || !track.clips.some((clip) => clip.start >= at)) return track;
  const clips = track.clips.map((clip) =>
    clip.start < at ? clip : { ...clip, start: clip.start + frames },
  );
  return { ...track, clips };
}

/** Tracks an edit that ripples also moves: unlocked tracks with sync lock on. */
export function syncTracks(sequence: Sequence): Track[] {
  return [...sequence.videoTracks, ...sequence.audioTracks].filter(
    (track) => track.syncLock && !track.locked,
  );
}
