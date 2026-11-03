import { describe, expect, it } from 'vitest';

import { matchesSearch } from './sorting';

describe('matchesSearch', () => {
  it('finds a name or a year, in any case', () => {
    expect(matchesSearch('Some Film (2016).mp4', 'some')).toBe(true);
    expect(matchesSearch('Some Film (2016).mp4', 'FILM')).toBe(true);
    expect(matchesSearch('Some Film (2016).mp4', '2016')).toBe(true);
    expect(matchesSearch('Some Film (2016).mp4', 'other')).toBe(false);
  });

  it('takes the words in any order', () => {
    expect(matchesSearch('Some Film (2016).mp4', 'film some')).toBe(true);
    expect(matchesSearch('Some Film (2016).mp4', 'film other')).toBe(false);
  });

  it('lets everything through with nothing asked', () => {
    expect(matchesSearch('Some Film (2016).mp4', '')).toBe(true);
    expect(matchesSearch('Some Film (2016).mp4', '  ')).toBe(true);
  });
});
