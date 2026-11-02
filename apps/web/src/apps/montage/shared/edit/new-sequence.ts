/** A file's name without its extension, for what's named after it. */
const stem = (name: string) => name.replace(/\.[^./\s]{1,5}$/, '') || name;

/**
 * File › New › Sequence From Clip, also used when media is dropped on an
 * empty timeline: a sequence set up to match a clip, with the clip on it.
 */
import { createClip, createSequence, newId } from '../model/create';
import { addItems } from '../model/items';
import { sourceFrames, sourceStart } from '../model/lookup';
import { hasAudio, hasVideo, markedRange, settingsFor } from '../model/sources';
import type { Project, Sequence, SourceItem, Track, TrackKind } from '../model/types';
import { secondsToFrames } from '../time';

/** A file's name without its extension, for what's named after it. */
const stem = (name: string) => name.replace(/\.[^./\s]{1,5}$/, '') || name;

function withClip(track: Track, clip: Track['clips'][number]): Track {
  return { ...track, clips: [clip] };
}

/**
 * File › New › Sequence From Clip: a sequence named after the item, set up
 * to match it, with the item (between its marks) on V1 and A1, or on
 * just one of them when `only` names the part that was dragged in.
 */
export function sequenceFromClip(
  project: Project,
  item: SourceItem,
  only: TrackKind | null = null,
): { project: Project; sequence: Sequence } {
  let sequence = createSequence(stem(item.name), settingsFor(item), item.binId);
  let sourceIn = sourceStart(item);
  let duration = sourceFrames(project, item, sequence);
  if (item.kind === 'media' && !item.info.still) {
    const { start, end } = markedRange(item);
    sourceIn = start;
    duration = Math.max(1, secondsToFrames(end - start, sequence.rate));
  }
  const video = hasVideo(item) && only !== 'audio';
  const audio = hasAudio(item) && only !== 'video';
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
