/**
 * Caption tracks and their captions: making, showing, styling and
 * retiming them, and turning them to and from caption files. A track's
 * captions stay in time order and never overlap; edits that would make
 * them overlap stop at the neighbouring caption.
 */
import type { Cue } from '../captions/subtitles';
import { createCaption, createCaptionTrack } from '../model/create';
import type { Caption, CaptionStyle, CaptionTrack, Id, Sequence } from '../model/types';
import { framesToSeconds, secondsToFrames, type FrameRate } from '../time';

export const captionEnd = (caption: Caption) => caption.start + caption.duration;

/** A caption, its track and where it is in the track. */
export function findCaption(sequence: Sequence, id: Id) {
  for (const track of sequence.captionTracks) {
    const index = track.captions.findIndex((c) => c.id === id);
    const caption = track.captions[index];
    if (caption) return { track, caption, index };
  }
  return null;
}

/** The track Program shows and export burns in, if any. */
export function shownCaptionTrack(sequence: Sequence): CaptionTrack | null {
  return sequence.captionTracks.find((t) => t.shown) ?? null;
}

/** The caption on `track` showing at `frame`. */
export function captionAt(track: CaptionTrack, frame: number): Caption | null {
  return track.captions.find((c) => c.start <= frame && frame < captionEnd(c)) ?? null;
}

function updateTrack(
  sequence: Sequence,
  trackId: Id,
  update: (track: CaptionTrack) => CaptionTrack,
): Sequence {
  const captionTracks = sequence.captionTracks.map((track) =>
    track.id === trackId ? update(track) : track,
  );
  return captionTracks.every((track, i) => track === sequence.captionTracks[i])
    ? sequence
    : { ...sequence, captionTracks };
}

/** A track's captions put back in time order. */
const sorted = (captions: Caption[]) => [...captions].sort((a, b) => a.start - b.start);

/** Adds a caption track on top, shown in place of any other. */
export function addCaptionTrack(sequence: Sequence): { sequence: Sequence; trackId: Id } {
  const numbers = sequence.captionTracks.map((t) => Number(/(\d+)$/.exec(t.name)?.[1] ?? 0));
  const track = createCaptionTrack(Math.max(0, ...numbers) + 1);
  const others = sequence.captionTracks.map((t) => (t.shown ? { ...t, shown: false } : t));
  return { sequence: { ...sequence, captionTracks: [track, ...others] }, trackId: track.id };
}

export function removeCaptionTrack(sequence: Sequence, trackId: Id): Sequence {
  const captionTracks = sequence.captionTracks.filter((t) => t.id !== trackId);
  return captionTracks.length === sequence.captionTracks.length
    ? sequence
    : { ...sequence, captionTracks };
}

/** Shows a track, hiding the others, or hides it. */
export function showCaptionTrack(sequence: Sequence, trackId: Id, shown: boolean): Sequence {
  if (!sequence.captionTracks.some((t) => t.id === trackId)) return sequence;
  const captionTracks = sequence.captionTracks.map((t) => {
    const next = t.id === trackId ? shown : shown ? false : t.shown;
    return next === t.shown ? t : { ...t, shown: next };
  });
  return { ...sequence, captionTracks };
}

export function setCaptionTrack(
  sequence: Sequence,
  trackId: Id,
  patch: Partial<Pick<CaptionTrack, 'name' | 'locked'>>,
): Sequence {
  return updateTrack(sequence, trackId, (t) => ({ ...t, ...patch }));
}

export function setCaptionStyle(
  sequence: Sequence,
  trackId: Id,
  patch: Partial<CaptionStyle>,
): Sequence {
  return updateTrack(sequence, trackId, (t) => ({ ...t, style: { ...t.style, ...patch } }));
}

/**
 * Adds a caption at `at` lasting up to `duration` frames, as Premiere's
 * Add New Caption Segment does: after the caption already there if `at`
 * falls on one, and cut short by the next. Null if there's no room or the
 * track is locked.
 */
export function addCaption(
  sequence: Sequence,
  trackId: Id,
  at: number,
  duration: number,
  text = '',
): { sequence: Sequence; captionId: Id } | null {
  const track = sequence.captionTracks.find((t) => t.id === trackId);
  if (!track || track.locked) return null;
  const under = captionAt(track, at);
  const start = Math.max(0, under ? captionEnd(under) : at);
  const next = track.captions.find((c) => c.start >= start);
  const length = Math.min(duration, (next?.start ?? Infinity) - start);
  if (length < 1) return null;
  const caption = createCaption(start, length, text);
  return {
    sequence: updateTrack(sequence, trackId, (t) => ({
      ...t,
      captions: sorted([...t.captions, caption]),
    })),
    captionId: caption.id,
  };
}

export function setCaptionText(sequence: Sequence, id: Id, text: string): Sequence {
  const found = findCaption(sequence, id);
  if (!found || found.track.locked || found.caption.text === text) return sequence;
  return updateTrack(sequence, found.track.id, (t) => ({
    ...t,
    captions: t.captions.map((c) => (c.id === id ? { ...c, text } : c)),
  }));
}

/**
 * Sets a caption's start and end frames, kept between its neighbours and
 * at least a frame long.
 */
export function retimeCaption(sequence: Sequence, id: Id, start: number, end: number): Sequence {
  const found = findCaption(sequence, id);
  if (!found || found.track.locked) return sequence;
  const { track, index, caption } = found;
  const before = track.captions[index - 1];
  const after = track.captions[index + 1];
  const from = Math.max(before ? captionEnd(before) : 0, Math.round(start));
  const to = Math.min(after?.start ?? Infinity, Math.round(end));
  if (to - from < 1) return sequence;
  if (from === caption.start && to === captionEnd(caption)) return sequence;
  return updateTrack(sequence, track.id, (t) => ({
    ...t,
    captions: t.captions.map((c) => (c.id === id ? { ...c, start: from, duration: to - from } : c)),
  }));
}

/**
 * How far `ids` can move by `delta` frames on their tracks without
 * passing a caption left behind or frame 0.
 */
export function captionMoveLimit(sequence: Sequence, ids: ReadonlySet<Id>, delta: number): number {
  let limit = delta;
  for (const track of sequence.captionTracks) {
    if (track.locked) continue;
    track.captions.forEach((c, i) => {
      if (!ids.has(c.id)) return;
      if (limit < 0) {
        const before = track.captions.slice(0, i).findLast((b) => !ids.has(b.id));
        limit = Math.max(limit, (before ? captionEnd(before) : 0) - c.start);
      } else {
        const after = track.captions.slice(i + 1).find((a) => !ids.has(a.id));
        if (after) limit = Math.min(limit, after.start - captionEnd(c));
      }
    });
  }
  return limit;
}

/** Moves captions by up to `delta` frames, stopping at those not moving. */
export function moveCaptions(sequence: Sequence, ids: ReadonlySet<Id>, delta: number): Sequence {
  const by = captionMoveLimit(sequence, ids, Math.round(delta));
  if (by === 0) return sequence;
  let next = sequence;
  for (const track of sequence.captionTracks) {
    if (track.locked || !track.captions.some((c) => ids.has(c.id))) continue;
    next = updateTrack(next, track.id, (t) => ({
      ...t,
      captions: t.captions.map((c) => (ids.has(c.id) ? { ...c, start: c.start + by } : c)),
    }));
  }
  return next;
}

export function removeCaptions(sequence: Sequence, ids: ReadonlySet<Id>): Sequence {
  let next = sequence;
  for (const track of sequence.captionTracks) {
    if (track.locked || !track.captions.some((c) => ids.has(c.id))) continue;
    next = updateTrack(next, track.id, (t) => ({
      ...t,
      captions: t.captions.filter((c) => !ids.has(c.id)),
    }));
  }
  return next;
}

/**
 * Captions for cues from a file, in frames at `rate`. A cue that starts
 * before the last one ends cuts the last one short, since a track's
 * captions can't overlap.
 */
export function captionsFromCues(cues: readonly Cue[], rate: FrameRate): Caption[] {
  const captions: Caption[] = [];
  for (const cue of [...cues].sort((a, b) => a.start - b.start)) {
    const start = secondsToFrames(cue.start, rate);
    const end = secondsToFrames(cue.end, rate);
    const last = captions.at(-1);
    if (last && captionEnd(last) > start) {
      if (start - last.start < 1) continue;
      captions[captions.length - 1] = { ...last, duration: start - last.start };
    }
    if (end - start >= 1) captions.push(createCaption(start, end - start, cue.text));
  }
  return captions;
}

/** A track's captions as cues for a file. */
export function cuesFromCaptions(track: CaptionTrack, rate: FrameRate): Cue[] {
  return track.captions
    .filter((c) => c.text.trim() !== '')
    .map((c) => ({
      start: framesToSeconds(c.start, rate),
      end: framesToSeconds(captionEnd(c), rate),
      text: c.text,
    }));
}

/** Adds a shown caption track holding `cues`, named `name`. */
export function importCaptions(
  sequence: Sequence,
  cues: readonly Cue[],
  name: string,
): { sequence: Sequence; trackId: Id } {
  const added = addCaptionTrack(sequence);
  const captions = captionsFromCues(cues, sequence.rate);
  return {
    sequence: updateTrack(added.sequence, added.trackId, (t) => ({ ...t, name, captions })),
    trackId: added.trackId,
  };
}
