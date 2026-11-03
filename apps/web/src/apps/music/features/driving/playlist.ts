/**
 * The owner's Driving Music playlist: a snapshot of its songs' names, played
 * through YouTube's official player. Only names and lengths are kept here; the
 * pictures stay on YouTube's servers.
 */
import type { Track } from '@/stores/player';

import { streamPath } from '../../shared/types';

import snapshot from './playlist.json';

export const DRIVING_ALBUM = snapshot.name;

export const DRIVING_LIST_URL = `https://music.youtube.com/playlist?list=${snapshot.id}`;

/** YouTube's thumbnails are 16:9; these sizes have no letterbox bars baked in. */
export const thumbnail = (videoId: string, size: 'small' | 'large' = 'large'): string =>
  `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/${size === 'large' ? 'hq720' : 'mqdefault'}.jpg`;

export const drivingTracks: Track[] = snapshot.songs.map((song) => ({
  path: streamPath(song.id),
  title: song.title,
  artist: song.artist,
  album: DRIVING_ALBUM,
  albumArtist: 'Various Artists',
  duration: song.duration,
  artwork: thumbnail(song.id),
}));
