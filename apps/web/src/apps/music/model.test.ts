import { describe, expect, it } from 'vitest';

import type { Track } from '@/stores/player';

import {
  describeTracks,
  filterTracks,
  formatDuration,
  groupAlbums,
  groupArtists,
  placeholderColors,
  sortTracks,
} from './model';
import { currentTag, titleFromName } from './library';

const track = (title: string, rest: Partial<Track> = {}): Track => ({
  path: `/home/user/Music/${title}.mp3`,
  title,
  artist: 'Echo',
  album: 'Glass',
  ...rest,
});

describe('currentTag', () => {
  it('shows sample songs made before the rename under the new name', () => {
    expect(currentTag('Nimbus Sessions')).toBe('Pepol Sessions');
    expect(currentTag('Nimbus Ensemble')).toBe('Pepol Ensemble');
  });

  it('leaves everything else alone', () => {
    expect(currentTag('Nimbus')).toBe('Nimbus');
    expect(currentTag(undefined)).toBeUndefined();
  });
});

describe('formatDuration', () => {
  it('formats minutes and hours', () => {
    expect(formatDuration(185.4)).toBe('3:05');
    expect(formatDuration(3723)).toBe('1:02:03');
    expect(formatDuration(0)).toBe('0:00');
  });

  it('leaves unknown lengths blank', () => {
    expect(formatDuration(undefined)).toBe('');
    expect(formatDuration(NaN)).toBe('');
  });
});

describe('sortTracks', () => {
  const tracks = [
    track('b', { artist: 'Zed', album: 'One', track: 2, duration: 30 }),
    track('a', { artist: 'Amy', album: 'Two', track: 1, duration: 90 }),
    track('c', { artist: 'Zed', album: 'One', track: 1, duration: 60 }),
  ];

  it('sorts by each column', () => {
    expect(sortTracks(tracks, 'title').map((t) => t.title)).toEqual(['a', 'b', 'c']);
    expect(sortTracks(tracks, 'artist').map((t) => t.title)).toEqual(['a', 'c', 'b']);
    expect(sortTracks(tracks, 'album').map((t) => t.title)).toEqual(['c', 'b', 'a']);
    expect(sortTracks(tracks, 'duration', true).map((t) => t.title)).toEqual(['a', 'c', 'b']);
  });

  it('sorts numbers in titles naturally', () => {
    expect(sortTracks([track('Song 10'), track('Song 9')], 'title').map((t) => t.title)).toEqual([
      'Song 9',
      'Song 10',
    ]);
  });
});

describe('filterTracks', () => {
  it('matches every word across fields', () => {
    const tracks = [track('Night Drive', { genre: 'Synthwave' }), track('Morning')];
    expect(filterTracks(tracks, 'night synth').map((t) => t.title)).toEqual(['Night Drive']);
    expect(filterTracks(tracks, '  ')).toHaveLength(2);
  });
});

describe('groupAlbums', () => {
  it('groups by album and orders tracks by number', () => {
    const albums = groupAlbums([
      track('two', { track: 2, year: 2020 }),
      track('one', { track: 1, artwork: 'blob:x' }),
      track('solo', { album: 'Other', artist: 'Amy' }),
    ]);
    expect(albums.map((a) => a.name)).toEqual(['Glass', 'Other']);
    expect(albums[0]?.tracks.map((t) => t.title)).toEqual(['one', 'two']);
    expect(albums[0]).toMatchObject({ artist: 'Echo', year: 2020, artwork: 'blob:x' });
  });

  it('marks compilations without an album artist', () => {
    const [album] = groupAlbums([track('a'), track('b', { artist: 'Other' })]);
    expect(album?.artist).toBe('Various Artists');
  });

  it('keeps unknown albums by different artists apart', () => {
    const albums = groupAlbums([
      track('a', { album: 'Unknown Album', artist: 'X' }),
      track('b', { album: 'Unknown Album', artist: 'Y' }),
    ]);
    expect(albums).toHaveLength(2);
  });
});

describe('groupArtists', () => {
  it('lists artists alphabetically', () => {
    const artists = groupArtists([track('a', { artist: 'Zed' }), track('b', { artist: 'amy' })]);
    expect(artists.map((a) => a.name)).toEqual(['amy', 'Zed']);
  });
});

describe('describeTracks', () => {
  it('summarises count and length', () => {
    expect(describeTracks([track('a')])).toBe('1 song');
    expect(describeTracks([track('a', { duration: 125 }), track('b', { duration: 60 })])).toBe(
      '2 songs, 3 minutes',
    );
    expect(describeTracks([track('a', { duration: 3900 })])).toBe('1 song, 1 hr 5 min');
    expect(describeTracks([track('a', { duration: 5.2 })])).toBe('1 song, 5 seconds');
  });
});

describe('titleFromName', () => {
  it('drops track numbers and extensions', () => {
    expect(titleFromName('01 - Night Drive.mp3')).toBe('Night Drive');
    expect(titleFromName('03 Tidal.wav')).toBe('Tidal');
    expect(titleFromName('1979.mp3')).toBe('1979');
    expect(titleFromName('2 Become 1.flac')).toBe('2 Become 1');
    expect(titleFromName('7. Seven.ogg')).toBe('Seven');
  });
});

describe('placeholderColors', () => {
  it('is stable for a name', () => {
    expect(placeholderColors('Glass')).toEqual(placeholderColors('Glass'));
  });
});
