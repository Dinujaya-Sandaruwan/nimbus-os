/**
 * Items made from other items: subclips, which cover part of a media
 * file, and a sequence made to match a clip with the clip already on it.
 */
import { createClip, createSequence, newId } from '../../shared/model/create';
import { addItems, uniqueName } from '../../shared/model/items';
import { sourceFrames, sourceStart } from '../../shared/model/lookup';
import { hasAudio, hasVideo, markedRange, settingsFor } from '../../shared/model/sources';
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
