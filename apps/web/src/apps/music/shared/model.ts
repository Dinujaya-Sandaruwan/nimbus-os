/** Sorting, grouping and formatting for the music library. */
import type { Track } from '@/stores/player';

/** 185.4 → "3:05"; an hour or more → "1:02:03". */
export function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export type SortKey = 'title' | 'artist' | 'album' | 'duration';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Album order: by album, then disc position, then title. */
function albumOrder(a: Track, b: Track): number {
  return (
    collator.compare(a.album, b.album) ||
    (a.track ?? 999) - (b.track ?? 999) ||
    collator.compare(a.title, b.title)
  );
}

export function sortTracks(tracks: Track[], key: SortKey, descending = false): Track[] {
  const compare = (a: Track, b: Track): number => {
    switch (key) {
      case 'title':
        return collator.compare(a.title, b.title) || collator.compare(a.artist, b.artist);
      case 'artist':
        return collator.compare(a.artist, b.artist) || albumOrder(a, b);
      case 'album':
        return albumOrder(a, b);
      case 'duration':
        return (a.duration ?? 0) - (b.duration ?? 0) || collator.compare(a.title, b.title);
    }
  };
  const sorted = [...tracks].sort(compare);
  return descending ? sorted.reverse() : sorted;
}

export function filterTracks(tracks: Track[], query: string): Track[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return tracks;
  return tracks.filter((t) => {
    const text = `${t.title} ${t.artist} ${t.album} ${t.genre ?? ''}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export interface Album {
  /** Album and album artist, so same-named albums by different artists stay apart. */
  key: string;
  name: string;
  artist: string;
  year?: number;
  genre?: string;
  artwork?: string;
  tracks: Track[];
}

/** Which album a song belongs to, so same-named albums by different artists stay apart. */
export function albumKeyOf(track: Track): string {
  const artist = track.albumArtist ?? track.artist;
  return `${track.album}\u0000${track.album === 'Unknown Album' ? artist : (track.albumArtist ?? '')}`;
}

export function groupAlbums(tracks: Track[]): Album[] {
  const albums = new Map<string, Album>();
  for (const track of tracks) {
    const artist = track.albumArtist ?? track.artist;
    const key = albumKeyOf(track);
    let album = albums.get(key);
    if (!album) {
      album = { key, name: track.album, artist, tracks: [] };
      albums.set(key, album);
    } else if (album.artist !== artist && !track.albumArtist) {
      album.artist = 'Various Artists';
    }
    album.tracks.push(track);
    album.year ??= track.year;
    album.genre ??= track.genre;
    album.artwork ??= track.artwork;
  }
  for (const album of albums.values()) album.tracks.sort(albumOrder);
  return [...albums.values()].sort(
    (a, b) => collator.compare(a.name, b.name) || collator.compare(a.artist, b.artist),
  );
}

export interface Artist {
  name: string;
  tracks: Track[];
}

export function groupArtists(tracks: Track[]): Artist[] {
  const artists = new Map<string, Track[]>();
  for (const track of tracks) {
    const list = artists.get(track.artist) ?? [];
    list.push(track);
    artists.set(track.artist, list);
  }
  return [...artists.entries()]
    .map(([name, list]) => ({ name, tracks: list.sort(albumOrder) }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

/** Total length of some songs, e.g. "12 songs, 48 minutes". */
export function describeTracks(tracks: Track[]): string {
  const songs = `${tracks.length} ${tracks.length === 1 ? 'song' : 'songs'}`;
  const seconds = tracks.reduce((sum, t) => sum + (t.duration ?? 0), 0);
  if (!seconds) return songs;
  if (seconds < 59.5) {
    const s = Math.round(seconds);
    return `${songs}, ${s} ${s === 1 ? 'second' : 'seconds'}`;
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${songs}, ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.floor(minutes / 60);
  return `${songs}, ${hours} hr ${minutes % 60} min`;
}

/** Two stable colours for artwork placeholders, picked from the album name. */
export function placeholderColors(name: string): [string, string] {
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  return [`hsl(${hue} 70% 62%)`, `hsl(${(hue + 50) % 360} 65% 42%)`];
}
