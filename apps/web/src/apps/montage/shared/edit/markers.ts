/**
 * In and out points and markers, on sequences, clips and media. Sequence
 * markers are in frames; clip and media markers in seconds of the source,
 * so they stay with the pictures when clips are trimmed.
 */
import { newId } from '../model/create';
import { clipAt, clipEnd } from '../model/lookup';
import type { Id, MediaItem, Marker, Project, Sequence } from '../model/types';
import { updateClips } from './sequence';

export function createMarker(time: number, settings: Partial<Omit<Marker, 'id'>> = {}): Marker {
  return {
    id: newId(),
    time,
    duration: 0,
    name: '',
    comment: '',
    color: 'green',
    type: 'comment',
    ...settings,
  };
}

/** Sets the in point; an out point before it is cleared, as in Premiere. */
export function setInPoint(sequence: Sequence, frame: number | null): Sequence {
  const outPoint =
    frame !== null && sequence.outPoint !== null && sequence.outPoint <= frame
      ? null
      : sequence.outPoint;
  return { ...sequence, inPoint: frame, outPoint };
}

/** Sets the out point (the last frame included is `frame - 1`); an in point after it is cleared. */
export function setOutPoint(sequence: Sequence, frame: number | null): Sequence {
  const inPoint =
    frame !== null && sequence.inPoint !== null && sequence.inPoint >= frame
      ? null
      : sequence.inPoint;
  return { ...sequence, inPoint, outPoint: frame };
}

/**
 * Mark Clip (X): in and out around the clip under `frame` on the topmost
 * of the given tracks that has one.
 */
export function markClip(sequence: Sequence, frame: number, trackIds: ReadonlySet<Id>): Sequence {
  const tracks = [...sequence.videoTracks.slice().reverse(), ...sequence.audioTracks].filter((t) =>
    trackIds.has(t.id),
  );
  for (const track of tracks) {
    const clip = clipAt(track, frame);
    if (clip) return { ...sequence, inPoint: clip.start, outPoint: clipEnd(clip) };
  }
  return sequence;
}

/** The range an in/out pair marks, defaulting to the whole of `length`. */
export function markedFrames(
  sequence: Pick<Sequence, 'inPoint' | 'outPoint'>,
  length: number,
): { from: number; to: number } {
  const from = sequence.inPoint ?? 0;
  const to = sequence.outPoint ?? length;
  return { from, to: Math.max(from, to) };
}

export function addSequenceMarker(sequence: Sequence, marker: Marker): Sequence {
  const markers = [...sequence.markers, marker].sort((a, b) => a.time - b.time);
  return { ...sequence, markers };
}

export function updateSequenceMarker(
  sequence: Sequence,
  id: Id,
  settings: Partial<Omit<Marker, 'id'>>,
): Sequence {
  if (!sequence.markers.some((m) => m.id === id)) return sequence;
  const markers = sequence.markers
    .map((m) => (m.id === id ? { ...m, ...settings } : m))
    .sort((a, b) => a.time - b.time);
  return { ...sequence, markers };
}

export function removeSequenceMarkers(sequence: Sequence, ids: ReadonlySet<Id> | 'all'): Sequence {
  const markers = ids === 'all' ? [] : sequence.markers.filter((m) => !ids.has(m.id));
  return markers.length === sequence.markers.length ? sequence : { ...sequence, markers };
}

export function addClipMarker(sequence: Sequence, clipId: Id, marker: Marker): Sequence {
  return updateClips(sequence, [clipId], (clip) => ({
    ...clip,
    markers: [...clip.markers, marker].sort((a, b) => a.time - b.time),
  }));
}

export function removeClipMarkers(
  sequence: Sequence,
  clipId: Id,
  ids: ReadonlySet<Id> | 'all',
): Sequence {
  return updateClips(sequence, [clipId], (clip) => ({
    ...clip,
    markers: ids === 'all' ? [] : clip.markers.filter((m) => !ids.has(m.id)),
  }));
}

/** Replaces a media item in the project with `fn` applied to it. */
export function updateMedia(project: Project, id: Id, fn: (item: MediaItem) => MediaItem): Project {
  const item = project.items[id];
  if (item?.kind !== 'media') return project;
  const next = fn(item);
  return next === item ? project : { ...project, items: { ...project.items, [id]: next } };
}

/** Sets a media item's in or out mark in the Source monitor, in seconds. */
export function setMediaMarks(
  project: Project,
  id: Id,
  marks: { inPoint?: number | null; outPoint?: number | null },
): Project {
  return updateMedia(project, id, (item) => {
    let inPoint = marks.inPoint === undefined ? item.inPoint : marks.inPoint;
    let outPoint = marks.outPoint === undefined ? item.outPoint : marks.outPoint;
    if (inPoint !== null && outPoint !== null && outPoint <= inPoint) {
      if (marks.inPoint !== undefined) outPoint = null;
      else inPoint = null;
    }
    return { ...item, inPoint, outPoint };
  });
}

export function addMediaMarker(project: Project, id: Id, marker: Marker): Project {
  return updateMedia(project, id, (item) => ({
    ...item,
    markers: [...item.markers, marker].sort((a, b) => a.time - b.time),
  }));
}
