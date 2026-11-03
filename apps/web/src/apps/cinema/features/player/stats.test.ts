import { describe, expect, it } from 'vitest';

import { bitrateLabel, containerOf } from './stats';

describe('containerOf', () => {
  it('names the containers we play, in any case', () => {
    expect(containerOf('/home/me/Videos/Some Film (2016).mkv')).toBe('Matroska');
    expect(containerOf('Some Film.MP4')).toBe('MP4');
    expect(containerOf('Some.Film.webm')).toBe('WebM');
  });

  it('says nothing of a name it can not tell from', () => {
    expect(containerOf('Some Film')).toBeNull();
    expect(containerOf('Some Film.xyz')).toBeNull();
  });
});

describe('bitrateLabel', () => {
  it('averages the size over the length', () => {
    expect(bitrateLabel(1_000_000_000, 2000)).toBe('4.0 Mbit/s');
    expect(bitrateLabel(5_000_000, 100)).toBe('400 kbit/s');
  });

  it('says nothing until both are known', () => {
    expect(bitrateLabel(null, 100)).toBeNull();
    expect(bitrateLabel(0, 100)).toBeNull();
    expect(bitrateLabel(5_000_000, 0)).toBeNull();
    expect(bitrateLabel(5_000_000, Number.NaN)).toBeNull();
    expect(bitrateLabel(5_000_000, Number.POSITIVE_INFINITY)).toBeNull();
  });
});
