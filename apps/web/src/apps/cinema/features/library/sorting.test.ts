import { describe, expect, it } from 'vitest';

import { matchesSearch, sortFilms } from './sorting';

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

describe('sortFilms', () => {
  const film = (name: string) => ({ name, path: `/Videos/${name}` });
  const first = film('Another Film.mp4');
  const second = film('Some Film.mp4');
  const third = film('Yet Another.mp4');
  const films = [third, first, second];
  const none = { durationOf: () => null, seenAt: () => 0 };
  const names = (sorted: { name: string }[]) => sorted.map(({ name }) => name);

  it('goes by name', () => {
    expect(sortFilms(films, 'name', none)).toEqual([first, second, third]);
  });

  it('puts the longest first, then those of unknown length by name', () => {
    const lengths: Record<string, number> = { [second.path]: 90, [third.path]: 7000 };
    const sorted = sortFilms(films, 'length', {
      ...none,
      durationOf: (path) => lengths[path] ?? null,
    });
    expect(names(sorted)).toEqual([third.name, second.name, first.name]);
  });

  it('puts the latest watched first, then those never watched by name', () => {
    const times: Record<string, number> = { [third.path]: 100, [second.path]: 200 };
    const sorted = sortFilms(films, 'recent', { ...none, seenAt: (path) => times[path] ?? 0 });
    expect(names(sorted)).toEqual([second.name, third.name, first.name]);
  });

  it('leaves the list it was given alone', () => {
    sortFilms(films, 'name', none);
    expect(films).toEqual([third, first, second]);
  });
});
