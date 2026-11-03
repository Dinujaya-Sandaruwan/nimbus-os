/** What Music's two sources have in common: a streamed song is a track whose path names a video. */
import type { Track } from '@/stores/player';

const STREAM_PREFIX = 'youtube:';

export const streamPath = (videoId: string): string => `${STREAM_PREFIX}${videoId}`;

/** The YouTube video behind a track or path, if it is streamed. */
export function streamId(item: Track | string | null | undefined): string | null {
  const path = typeof item === 'string' ? item : item?.path;
  return path?.startsWith(STREAM_PREFIX) ? path.slice(STREAM_PREFIX.length) : null;
}

export const isStream = (item: Track | string | null | undefined): boolean =>
  streamId(item) !== null;

export const youTubeUrl = (videoId: string): string =>
  `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

/** Where a song comes from, each with its own remembered shuffle setting. */
export type Source = 'driving' | 'local';

export const sourceOf = (track: Track | null | undefined): Source =>
  isStream(track) ? 'driving' : 'local';
