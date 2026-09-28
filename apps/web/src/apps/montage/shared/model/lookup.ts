/** Reading the project: finding items, tracks and clips, and mapping time. */
import { framesToSeconds, secondsToFrames } from '../time';
import type {
  Clip,
  Id,
  MediaItem,
  Project,
  ProjectItem,
  Sequence,
  SourceItem,
  Track,
} from './types';

export function getItem(project: Project, id: Id | null | undefined): ProjectItem | null {
  return id ? (project.items[id] ?? null) : null;
}

export function getSequence(project: Project, id: Id | null | undefined): Sequence | null {
  const item = getItem(project, id);
  return item?.kind === 'sequence' ? item : null;
}

export function getSource(project: Project, id: Id | null | undefined): SourceItem | null {
  const item = getItem(project, id);
  return item && item.kind !== 'bin' ? item : null;
}

export function getMedia(project: Project, id: Id | null | undefined): MediaItem | null {
  const item = getItem(project, id);
  return item?.kind === 'media' ? item : null;
}

/** The items directly inside a bin (null for the top level). */
export function itemsIn(project: Project, binId: Id | null): ProjectItem[] {
  return Object.values(project.items).filter((item) => item.binId === binId);
}

/** Whether `id` is `binId` or sits somewhere inside it. */
export function isInside(project: Project, id: Id, binId: Id): boolean {
  for (let item = getItem(project, id); item; item = getItem(project, item.binId)) {
    if (item.id === binId) return true;
  }
  return false;
}

/** Video tracks top to bottom, then audio tracks top to bottom, as the timeline shows them. */
export function allTracks(sequence: Sequence): Track[] {
  return [...sequence.videoTracks.slice().reverse(), ...sequence.audioTracks];
}

export function findTrack(sequence: Sequence, trackId: Id): Track | null {
  return (
    sequence.videoTracks.find((t) => t.id === trackId) ??
    sequence.audioTracks.find((t) => t.id === trackId) ??
    null
  );
}

/** "V1", "A2": the short name shown in track headers. */
export function trackLabel(sequence: Sequence, track: Track): string {
  const list = track.kind === 'video' ? sequence.videoTracks : sequence.audioTracks;
  return `${track.kind === 'video' ? 'V' : 'A'}${String(list.indexOf(track) + 1)}`;
}

export interface ClipRef {
  track: Track;
  clip: Clip;
  index: number;
}

export function findClip(sequence: Sequence, clipId: Id): ClipRef | null {
  for (const track of allTracks(sequence)) {
    const index = track.clips.findIndex((c) => c.id === clipId);
    const clip = track.clips[index];
    if (clip) return { track, clip, index };
  }
  return null;
}

export function allClips(sequence: Sequence): ClipRef[] {
  return allTracks(sequence).flatMap((track) =>
    track.clips.map((clip, index) => ({ track, clip, index })),
  );
}

/** The clips linked to this one, itself included. */
export function linkedClips(sequence: Sequence, clip: Clip): ClipRef[] {
  if (!clip.linkId) return allClips(sequence).filter((ref) => ref.clip.id === clip.id);
  return allClips(sequence).filter((ref) => ref.clip.linkId === clip.linkId);
}

/** `ids` plus their grouped clips, and their linked clips when linked selection is on. */
export function expandSelection(sequence: Sequence, ids: readonly Id[], linked: boolean): Id[] {
  const refs = allClips(sequence);
  const picked = new Set(ids);
  const links = new Set<Id>();
  const groups = new Set<Id>();
  for (const { clip } of refs) {
    if (!picked.has(clip.id)) continue;
    if (linked && clip.linkId) links.add(clip.linkId);
    if (clip.groupId) groups.add(clip.groupId);
  }
  return refs
    .filter(
      ({ clip }) =>
        picked.has(clip.id) ||
        (clip.linkId !== null && links.has(clip.linkId)) ||
        (clip.groupId !== null && groups.has(clip.groupId)),
    )
    .map(({ clip }) => clip.id);
}

export function clipEnd(clip: Clip): number {
  return clip.start + clip.duration;
}

/** The clip on the track showing at `frame`, if any. */
export function clipAt(track: Track, frame: number): Clip | null {
  return track.clips.find((c) => c.start <= frame && frame < clipEnd(c)) ?? null;
}

/** The frame after the last clip ends. */
export function sequenceDuration(sequence: Sequence): number {
  let end = 0;
  for (const { clip } of allClips(sequence)) end = Math.max(end, clipEnd(clip));
  return end;
}

/** How much of the source a clip covers, in source seconds. */
export function clipSourceSpan(clip: Clip, sequence: Sequence): number {
  return framesToSeconds(clip.duration, sequence.rate) * clip.speed;
}

/** Seconds into the clip's source shown at sequence frame `frame`. */
export function sourceTime(clip: Clip, sequence: Sequence, frame: number): number {
  const local = framesToSeconds(frame - clip.start, sequence.rate) * clip.speed;
  if (!clip.reversed) return clip.sourceIn + local;
  const step = framesToSeconds(1, sequence.rate) * clip.speed;
  return clip.sourceIn + clipSourceSpan(clip, sequence) - local - step;
}

/**
 * How long a source item plays, in seconds; Infinity for stills and
 * generated items, which stretch to any length.
 */
export function sourceDuration(item: SourceItem): number {
  if (item.kind === 'media') {
    if (item.info.still) return Infinity;
    return item.range ? item.range.end - item.range.start : item.info.duration;
  }
  if (item.kind === 'generated') return Infinity;
  return framesToSeconds(sequenceDuration(item), item.rate);
}

/** Where a source item's usable media begins, in seconds (subclips start later). */
export function sourceStart(item: SourceItem): number {
  return item.kind === 'media' && item.range ? item.range.start : 0;
}

/** A source's length in frames of `sequence`, for placing it whole. */
export function sourceFrames(project: Project, item: SourceItem, sequence: Sequence): number {
  const seconds = sourceDuration(item);
  const length = Number.isFinite(seconds) ? seconds : project.settings.stillDuration;
  return Math.max(1, secondsToFrames(length, sequence.rate));
}
