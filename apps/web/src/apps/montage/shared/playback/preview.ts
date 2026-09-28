/**
 * The Source monitor plays a single item through the same renderer and
 * audio engine as sequences, by wrapping it in a sequence of its own that
 * matches it. Frames of that sequence map straight to the item's seconds.
 */
import { createClip, createSequence } from '../model/create';
import { sourceFrames, sourceStart } from '../model/lookup';
import { hasAudio, hasVideo, settingsFor } from '../model/sources';
import type { Project, Sequence, SourceItem } from '../model/types';
import { framesToSeconds, secondsToFrames } from '../time';

const previews = new WeakMap<SourceItem, Sequence>();

/** A sequence showing all of `item` from its first frame; the same object while the item is unchanged. */
export function previewSequence(project: Project, item: SourceItem): Sequence {
  const known = previews.get(item);
  if (known) return known;
  const base = createSequence(item.name, settingsFor(item), null, { video: 1, audio: 1 });
  const placement = {
    start: 0,
    duration: sourceFrames(project, item, base),
    sourceIn: sourceStart(item),
  };
  const clip = (kind: 'video' | 'audio') => ({
    ...createClip(kind, item, base, placement),
    id: `preview:${kind}:${item.id}`,
  });
  const [v1] = base.videoTracks;
  const [a1] = base.audioTracks;
  const sequence: Sequence = {
    ...base,
    id: `preview:${item.id}`,
    videoTracks: v1 ? [{ ...v1, clips: hasVideo(item) ? [clip('video')] : [] }] : [],
    audioTracks: a1 ? [{ ...a1, clips: hasAudio(item) ? [clip('audio')] : [] }] : [],
  };
  previews.set(item, sequence);
  return sequence;
}

/** The preview frame showing the item at `time` seconds (file seconds for media). */
export function previewFrame(item: SourceItem, sequence: Sequence, time: number): number {
  return secondsToFrames(time - sourceStart(item), sequence.rate);
}

/** The item's seconds at a preview frame. */
export function previewTime(item: SourceItem, sequence: Sequence, frame: number): number {
  return sourceStart(item) + framesToSeconds(frame, sequence.rate);
}
