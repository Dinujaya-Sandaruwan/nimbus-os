/**
 * Create Multi-Camera Source Sequence, as in Premiere: video files of the
 * same moment, one per video track in sync, which a clip in another
 * sequence plays one angle of at a time.
 */
import { createClip, createSequence } from '../../shared/model/create';
import { addItems, uniqueName } from '../../shared/model/items';
import { sourceDuration, sourceStart } from '../../shared/model/lookup';
import { markedRange, settingsFor } from '../../shared/model/sources';
import type { Id, MediaItem, Project, Sequence } from '../../shared/model/types';
import { secondsToFrames } from '../../shared/time';

/** What lines the angles up: their in points, their out points or their first markers. */
export type CameraSync = 'in' | 'out' | 'marker';

export interface MultiCameraOptions {
  sync: CameraSync;
  /** The angle whose sound goes on A1 (0 for Camera 1). */
  audioCamera: number;
}

/** The selected items that can be angles: video files, not stills. */
export function cameraSources(project: Project, ids: readonly Id[]): MediaItem[] {
  return ids
    .map((id) => project.items[id])
    .filter(
      (item): item is MediaItem => item?.kind === 'media' && item.info.hasVideo && !item.info.still,
    );
}

/** Where in its file an angle meets the others, in file seconds. */
export function syncPoint(item: MediaItem, sync: CameraSync): number {
  if (sync === 'in') return markedRange(item).start;
  if (sync === 'out') return markedRange(item).end;
  const start = sourceStart(item);
  const end = start + sourceDuration(item);
  const times = item.markers.map((m) => m.time).filter((t) => t >= start && t <= end);
  return times.length ? Math.min(...times) : start;
}

/**
 * A multi-camera source sequence of `items`, each whole on a video track
 * of its own, shifted so their sync points meet and the earliest starts
 * the sequence. It matches the first item and sits in its bin.
 */
export function multiCameraSequence(
  project: Project,
  items: readonly MediaItem[],
  { sync, audioCamera }: MultiCameraOptions,
): { project: Project; sequence: Sequence } {
  const [first] = items;
  if (!first) throw new Error('A multi-camera sequence needs at least one angle');
  const name = uniqueName(project, `${first.name} Multicam`, first.binId);
  let sequence: Sequence = {
    ...createSequence(name, settingsFor(first), first.binId, {
      video: items.length,
      audio: 1,
    }),
    multiCamera: true,
  };
  // Seconds from each file's start to its sync point; the longest lead starts at 0.
  const leads = items.map((item) => syncPoint(item, sync) - sourceStart(item));
  const lead = Math.max(...leads);
  const placements = items.map((item, i) => ({
    start: secondsToFrames(lead - (leads[i] ?? 0), sequence.rate),
    duration: Math.max(1, secondsToFrames(sourceDuration(item), sequence.rate)),
    sourceIn: sourceStart(item),
  }));
  const videoTracks = sequence.videoTracks.map((track, i) => {
    const item = items[i];
    const placement = placements[i];
    if (!item || !placement) return track;
    return { ...track, clips: [createClip('video', item, sequence, placement)] };
  });
  const sound = items[audioCamera];
  const soundPlacement = placements[audioCamera];
  const audioTracks = sequence.audioTracks.map((track, i) =>
    i === 0 && sound?.info.hasAudio && soundPlacement
      ? { ...track, clips: [createClip('audio', sound, sequence, soundPlacement)] }
      : track,
  );
  sequence = { ...sequence, videoTracks, audioTracks };
  return { project: addItems(project, [sequence]), sequence };
}
