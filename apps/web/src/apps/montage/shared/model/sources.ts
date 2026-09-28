/** What a source item holds: pictures, sound, a marked part, the settings it suits. */
import { DEFAULT_SEQUENCE, sourceSize, type SequenceSettings } from './create';
import type { MediaItem, SourceItem } from './types';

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

export function hasVideo(item: SourceItem): boolean {
  return item.kind !== 'media' || item.info.hasVideo;
}

export function hasAudio(item: SourceItem): boolean {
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
