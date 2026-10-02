/**
 * Moving clips: dragging them along and between tracks, nudging, and
 * Alt-dragging copies. Moved clips overwrite what they land on, or with
 * Insert push it along. Video and audio clips move by their own number
 * of tracks, since linked audio moves the opposite way to its video.
 */
import { newId } from '../model/create';
import { findClip, type ClipRef } from '../model/lookup';
import type { Clip, Id, Sequence, Track } from '../model/types';
import { placeClips, type PlaceMode, type Placement } from './place';
import { idRemapper, removeClips } from './sequence';

export interface Move {
  frames: number;
  /** Tracks up (positive) or down among video tracks. */
  videoTracks: number;
  /** Tracks down (positive) or up among audio tracks. */
  audioTracks: number;
}

export interface MoveResult {
  sequence: Sequence;
  /** The move made, after keeping clips on the sequence and off locked tracks. */
  move: Move;
  /** The moved clips' ids, which are new for copies. */
  ids: Id[];
}

/** How far a set of track indexes can shift while staying on unlocked tracks. */
function trackShift(tracks: Track[], indexes: number[], wanted: number): number {
  if (!indexes.length || !wanted) return 0;
  const fits = (shift: number) =>
    indexes.every((i) => {
      const target = tracks[i + shift];
      return target !== undefined && !target.locked;
    });
  // Step back towards no shift until every clip lands on a usable track.
  for (let shift = wanted; shift !== 0; shift -= Math.sign(wanted)) if (fits(shift)) return shift;
  return 0;
}

export function moveClips(
  sequence: Sequence,
  ids: readonly Id[],
  wanted: Move,
  mode: PlaceMode = 'overwrite',
  copy = false,
): MoveResult {
  const refs = ids
    .map((id) => findClip(sequence, id))
    .filter((ref): ref is ClipRef => ref !== null && !ref.track.locked);
  if (!refs.length)
    return { sequence, move: { frames: 0, videoTracks: 0, audioTracks: 0 }, ids: [] };
  const earliest = Math.min(...refs.map((ref) => ref.clip.start));
  const indexOf = (ref: ClipRef) =>
    (ref.track.kind === 'video' ? sequence.videoTracks : sequence.audioTracks).indexOf(ref.track);
  const videoRefs = refs.filter((ref) => ref.track.kind === 'video');
  const audioRefs = refs.filter((ref) => ref.track.kind === 'audio');
  const move: Move = {
    frames: Math.max(-earliest, wanted.frames),
    videoTracks: trackShift(sequence.videoTracks, videoRefs.map(indexOf), wanted.videoTracks),
    audioTracks: trackShift(sequence.audioTracks, audioRefs.map(indexOf), wanted.audioTracks),
  };
  if (!move.frames && !move.videoTracks && !move.audioTracks && !copy)
    return { sequence, move, ids: refs.map((ref) => ref.clip.id) };

  const links = idRemapper();
  const groups = idRemapper();
  const placements: Placement[] = refs.map((ref) => {
    const video = ref.track.kind === 'video';
    const tracks = video ? sequence.videoTracks : sequence.audioTracks;
    const target =
      tracks[indexOf(ref) + (video ? move.videoTracks : move.audioTracks)] ?? ref.track;
    const moved: Clip = { ...ref.clip, start: ref.clip.start + move.frames };
    return {
      trackId: target.id,
      clip: copy
        ? { ...moved, id: newId(), linkId: links(moved.linkId), groupId: groups(moved.groupId) }
        : moved,
    };
  });
  const base = copy
    ? sequence
    : removeClips(
        sequence,
        refs.map((ref) => ref.clip.id),
      );
  return {
    sequence: placeClips(base, placements, mode),
    move,
    ids: placements.map((p) => p.clip.id),
  };
}
