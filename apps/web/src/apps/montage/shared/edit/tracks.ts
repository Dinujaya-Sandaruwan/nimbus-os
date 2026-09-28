/** Adding, removing and setting up tracks. */
import { createTrack } from '../model/create';
import type { Id, Sequence, Track, TrackKind } from '../model/types';
import { mapTracks } from './sequence';

const listKey = (kind: TrackKind) => (kind === 'video' ? 'videoTracks' : 'audioTracks');

/**
 * Adds `count` empty tracks of a kind at `index` in its list (V1 and A1
 * are index 0), or after the last one.
 */
export function addTracks(
  sequence: Sequence,
  kind: TrackKind,
  count = 1,
  index?: number,
): { sequence: Sequence; ids: Id[] } {
  const list = sequence[listKey(kind)];
  const at = Math.max(0, Math.min(list.length, index ?? list.length));
  const added = Array.from({ length: count }, (_, i) => createTrack(kind, list.length + i + 1));
  return {
    sequence: { ...sequence, [listKey(kind)]: [...list.slice(0, at), ...added, ...list.slice(at)] },
    ids: added.map((track) => track.id),
  };
}

/** Deletes tracks, keeping at least one of each kind. */
export function deleteTracks(sequence: Sequence, ids: ReadonlySet<Id>): Sequence {
  const keep = (list: Track[]) => {
    const left = list.filter((track) => !ids.has(track.id));
    return left.length ? left : list.slice(0, 1);
  };
  const videoTracks = keep(sequence.videoTracks);
  const audioTracks = keep(sequence.audioTracks);
  if (
    videoTracks.length === sequence.videoTracks.length &&
    audioTracks.length === sequence.audioTracks.length
  )
    return sequence;
  return { ...sequence, videoTracks, audioTracks };
}

/** The ids of tracks of `kind` (or both) with nothing on them. */
export function emptyTracks(sequence: Sequence, kind?: TrackKind): Set<Id> {
  const tracks = kind
    ? sequence[listKey(kind)]
    : [...sequence.videoTracks, ...sequence.audioTracks];
  return new Set(tracks.filter((track) => !track.clips.length).map((track) => track.id));
}

export type TrackSettings = Partial<
  Pick<Track, 'name' | 'locked' | 'syncLock' | 'output' | 'solo' | 'height' | 'volume' | 'pan'>
>;

export function setTrack(sequence: Sequence, id: Id, settings: TrackSettings): Sequence {
  return mapTracks(sequence, (track) => (track.id === id ? { ...track, ...settings } : track));
}

/** Sets something on every track of a kind, e.g. sync lock for all audio tracks. */
export function setAllTracks(
  sequence: Sequence,
  kind: TrackKind,
  settings: TrackSettings,
): Sequence {
  return mapTracks(sequence, (track) => (track.kind === kind ? { ...track, ...settings } : track));
}

/** Whether a track is heard: not muted, and soloed if any audio track is. */
export function audible(sequence: Sequence, track: Track): boolean {
  if (!track.output) return false;
  const soloing = sequence.audioTracks.some((t) => t.solo);
  return !soloing || track.solo;
}
