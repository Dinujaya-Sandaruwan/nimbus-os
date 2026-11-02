/**
 * Taking clips and gaps out of a sequence. Ripple Delete and closing a
 * gap pull later clips left on the tracks involved and on sync-locked
 * tracks, by as much as every one of those tracks has room for; a
 * sync-locked track with something in the way holds the ripple back, as
 * in Premiere.
 */
import { clipEnd, findClip } from '../model/lookup';
import type { Id, Sequence, Track } from '../model/types';
import { mapTracks, removeClips, roomBefore, shiftFrom } from './sequence';

/** Frames covered by several clips, merged into separate stretches, latest first. */
function mergedRanges(ranges: { from: number; to: number }[]): { from: number; to: number }[] {
  const sorted = [...ranges].sort((a, b) => a.from - b.from);
  const merged: { from: number; to: number }[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && range.from <= last.to) last.to = Math.max(last.to, range.to);
    else merged.push({ ...range });
  }
  return merged.reverse();
}

/**
 * Pulls what starts at or after `to` left by up to `to - from` frames on
 * the given tracks and the sync-locked ones. Returns the new sequence and
 * how far it moved.
 */
export function rippleClose(
  sequence: Sequence,
  from: number,
  to: number,
  trackIds: ReadonlySet<Id>,
): { sequence: Sequence; frames: number } {
  const involved = (track: Track) => !track.locked && (track.syncLock || trackIds.has(track.id));
  const tracks = [...sequence.videoTracks, ...sequence.audioTracks].filter(involved);
  const frames = Math.min(to - from, ...tracks.map((track) => roomBefore(track, to, from)));
  if (frames <= 0) return { sequence, frames: 0 };
  return {
    sequence: mapTracks(sequence, (track) =>
      involved(track) ? shiftFrom(track, to, -frames) : track,
    ),
    frames,
  };
}

/**
 * Ripple Delete: removes the clips and closes the gaps they leave.
 * `held` is whether a sync-locked track kept a gap from closing fully.
 */
export function rippleDelete(
  sequence: Sequence,
  ids: readonly Id[],
): { sequence: Sequence; held: boolean } {
  const refs = ids.map((id) => findClip(sequence, id)).filter((ref) => ref && !ref.track.locked);
  const trackIds = new Set(refs.map((ref) => ref?.track.id ?? ''));
  const ranges = refs.flatMap((ref) =>
    ref ? [{ from: ref.clip.start, to: clipEnd(ref.clip) }] : [],
  );
  let next = removeClips(sequence, ids);
  let held = false;
  for (const range of mergedRanges(ranges)) {
    const closed = rippleClose(next, range.from, range.to, trackIds);
    if (closed.frames < range.to - range.from) held = true;
    next = closed.sequence;
  }
  return { sequence: next, held };
}

/** The empty stretch on the track around `frame`, if `frame` is in a gap between clips. */
export function gapAt(track: Track, frame: number): { from: number; to: number } | null {
  let from = 0;
  for (const clip of track.clips) {
    if (clip.start > frame) return frame >= from ? { from, to: clip.start } : null;
    if (clipEnd(clip) > frame) return null;
    from = clipEnd(clip);
  }
  return null;
}

/** Closes the gap at `frame` on the track, rippling later clips left. */
export function closeGap(
  sequence: Sequence,
  trackId: Id,
  frame: number,
): { sequence: Sequence; held: boolean } {
  const track = [...sequence.videoTracks, ...sequence.audioTracks].find((t) => t.id === trackId);
  const gap = track && !track.locked ? gapAt(track, frame) : null;
  if (!gap) return { sequence, held: false };
  const closed = rippleClose(sequence, gap.from, gap.to, new Set([trackId]));
  return { sequence: closed.sequence, held: closed.frames < gap.to - gap.from };
}
