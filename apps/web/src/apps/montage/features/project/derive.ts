/**
 * Items made from other items: subclips, which cover part of a media
 * file, and a sequence made to match a clip with the clip already on it.
 */
import {
  createClip,
  createSequence,
  DEFAULT_SEQUENCE,
  newId,
  sourceSize,
  type SequenceSettings,
} from '../../shared/model/create';
import { sourceFrames, sourceStart } from '../../shared/model/lookup';
import type {
  Id,
  MediaItem,
  Project,
  ProjectItem,
  Sequence,
  SourceItem,
  Track,
} from '../../shared/model/types';
import { secondsToFrames } from '../../shared/time';
import { addItems, uniqueName } from './items';

/** The part of a media item its in and out marks cover, in file seconds. */
export function markedRange(item: MediaItem): { start: number; end: number } {
  const start = item.range?.start ?? 0;
  const end = item.range?.end ?? item.info.duration;
  const inPoint = item.inPoint ?? start;
  const outPoint = item.outPoint ?? end;
  return {
    start: Math.max(start, Math.min(inPoint, end)),
    end: Math.min(end, Math.max(outPoint, start)),
  };
}

/** Whether a subclip can be made of the item: a video or audio file with some length. */
export function canSubclip(item: ProjectItem | undefined): item is MediaItem {
  if (item?.kind !== 'media' || item.info.still) return false;
  const { start, end } = markedRange(item);
  return end > start;
}

/**
 * A subclip of the part between the item's in and out marks, beside it in
 * its bin. The marks stay on the original.
 */
export function makeSubclip(
  project: Project,
  item: MediaItem,
): { project: Project; subclip: MediaItem } {
  const subclip: MediaItem = {
    ...item,
    id: newId(),
    name: uniqueName(project, `${item.name}.Subclip`, item.binId),
    range: markedRange(item),
    inPoint: null,
    outPoint: null,
    markers: item.markers.map((marker) => ({ ...marker, id: newId() })),
  };
  return { project: addItems(project, [subclip]), subclip };
}

function hasVideo(item: SourceItem): boolean {
  return item.kind !== 'media' || item.info.hasVideo;
}

function hasAudio(item: SourceItem): boolean {
  if (item.kind === 'media') return item.info.hasAudio;
  return item.kind === 'sequence' || item.generator === 'bars-and-tone';
}

/** Sequence settings matching a clip's picture size, frame rate and sample rate. */
export function settingsFor(item: SourceItem): SequenceSettings {
  const size = hasVideo(item) ? sourceSize(item) : DEFAULT_SEQUENCE;
  let rate = DEFAULT_SEQUENCE.rate;
  if (item.kind !== 'media') rate = item.rate;
  else if (item.info.rate) rate = item.info.rate;
  let sampleRate = DEFAULT_SEQUENCE.sampleRate;
  if (item.kind === 'media' && item.info.sampleRate) sampleRate = item.info.sampleRate;
  else if (item.kind === 'sequence') sampleRate = item.sampleRate;
  return {
    width: size.width || DEFAULT_SEQUENCE.width,
    height: size.height || DEFAULT_SEQUENCE.height,
    rate,
    sampleRate,
  };
}

function withClip(track: Track, clip: Track['clips'][number]): Track {
  return { ...track, clips: [clip] };
}

/**
 * File › New › Sequence From Clip: a sequence named after the item, set up
 * to match it, with the item (between its marks) on V1 and A1.
 */
export function sequenceFromClip(
  project: Project,
  item: SourceItem,
): { project: Project; sequence: Sequence } {
  let sequence = createSequence(item.name, settingsFor(item), item.binId);
  let sourceIn = sourceStart(item);
  let duration = sourceFrames(project, item, sequence);
  if (item.kind === 'media' && !item.info.still) {
    const { start, end } = markedRange(item);
    sourceIn = start;
    duration = Math.max(1, secondsToFrames(end - start, sequence.rate));
  }
  const video = hasVideo(item);
  const audio = hasAudio(item);
  const linkId = video && audio ? newId() : null;
  const placement = { start: 0, duration: Math.max(1, duration), sourceIn, linkId };
  const [v1, ...videoRest] = sequence.videoTracks;
  const [a1, ...audioRest] = sequence.audioTracks;
  if (video && v1)
    sequence = {
      ...sequence,
      videoTracks: [withClip(v1, createClip('video', item, sequence, placement)), ...videoRest],
    };
  if (audio && a1)
    sequence = {
      ...sequence,
      audioTracks: [withClip(a1, createClip('audio', item, sequence, placement)), ...audioRest],
    };
  return { project: addItems(project, [sequence]), sequence };
}

/** Items among `ids` a sequence can be made from. */
export function sequenceSources(project: Project, ids: readonly Id[]): SourceItem[] {
  return ids
    .map((id) => project.items[id])
    .filter((item): item is SourceItem => item !== undefined && item.kind !== 'bin');
}
