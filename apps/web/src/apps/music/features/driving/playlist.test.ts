import { describe, expect, it } from 'vitest';

import { streamId } from '../../shared/types';

import { drivingTracks, thumbnail } from './playlist';
import snapshot from './playlist.json';

describe('the Driving Music snapshot', () => {
  it('has every song once, with a length', () => {
    expect(snapshot.songs).toHaveLength(57);
    expect(new Set(snapshot.songs.map((s) => s.id)).size).toBe(57);
    for (const song of snapshot.songs) expect(song.duration).toBeGreaterThan(0);
  });

  it('shows clean names: no video jargon or channel handles', () => {
    for (const { title, artist } of snapshot.songs) {
      expect(`${title} ${artist}`).not.toMatch(
        /official|lyric|music video|audio spectrum|320kbps|\| *ep|\bep \d|@|\[oa\]/i,
      );
      expect(title.trim()).toBe(title);
      expect(artist).not.toBe('');
    }
  });

  it('keeps the Sinhala names', () => {
    const titles = snapshot.songs.map((s) => s.title).join(' ');
    expect(titles).toContain('ගජගා');
    expect(titles).toContain('කුවන්නා');
  });

  it('turns songs into tracks that point at their video', () => {
    const first = drivingTracks[0];
    expect(streamId(first)).toBe('rpKzVztiqnA');
    expect(first?.album).toBe('Driving Music');
    expect(first?.artwork).toBe('https://i.ytimg.com/vi/rpKzVztiqnA/hq720.jpg');
    expect(thumbnail('abc', 'small')).toBe('https://i.ytimg.com/vi/abc/mqdefault.jpg');
  });
});
