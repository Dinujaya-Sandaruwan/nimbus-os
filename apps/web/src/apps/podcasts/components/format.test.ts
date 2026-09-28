import { describe, expect, it } from 'vitest';

import {
  episodeLabel,
  formatDate,
  formatLength,
  formatSize,
  formatTime,
  remaining,
} from './format';

describe('format', () => {
  it('writes times and lengths', () => {
    expect(formatTime(3723.9)).toBe('1:02:03');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(undefined)).toBe('0:00');
    expect(formatLength(3900)).toBe('1 hr 5 min');
    expect(formatLength(3600)).toBe('1 hr');
    expect(formatLength(20)).toBe('20 sec');
  });

  it('says how much of an episode is left', () => {
    expect(remaining(3600, undefined)).toBe('1 hr');
    expect(remaining(3600, { position: 2400, played: false, updated: 0 })).toBe('20 min left');
    expect(remaining(3600, { position: 0, played: true, updated: 0 })).toBe('Played');
  });

  it('dates episodes relative to today', () => {
    const now = new Date(2026, 8, 28, 15).getTime();
    expect(formatDate(new Date(2026, 8, 28, 1).getTime(), now)).toBe('Today');
    expect(formatDate(new Date(2026, 8, 27, 23).getTime(), now)).toBe('Yesterday');
    expect(formatDate(new Date(2026, 8, 24).getTime(), now)).toBe('4 days ago');
    expect(formatDate(new Date(2021, 2, 12).getTime(), now)).toMatch(/2021/);
  });

  it('labels numbered and special episodes', () => {
    expect(episodeLabel({ season: 2, number: 14, type: 'full' })).toBe('S2 E14');
    expect(episodeLabel({ type: 'trailer' })).toBe('Trailer');
    expect(episodeLabel({ type: 'full' })).toBe('');
  });

  it('writes sizes', () => {
    expect(formatSize(500)).toBe('500 B');
    expect(formatSize(13_000_000)).toBe('12 MB');
    expect(formatSize(1_500_000)).toBe('1.4 MB');
  });
});
