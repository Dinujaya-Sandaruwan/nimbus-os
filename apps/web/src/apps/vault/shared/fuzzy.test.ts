import { describe, expect, it } from 'vitest';

import { fuzzyMatch } from './fuzzy';

describe('fuzzyMatch', () => {
  it('finds letters in order, and nothing else', () => {
    expect(fuzzyMatch('pln', 'Plan')?.positions).toEqual([0, 1, 3]);
    expect(fuzzyMatch('nlp', 'Plan')).toBeNull();
    expect(fuzzyMatch('', 'Plan')?.positions).toEqual([]);
  });

  it('ranks whole names over scattered letters, and word starts over middles', () => {
    const score = (query: string, text: string) => fuzzyMatch(query, text)?.score ?? -Infinity;
    expect(score('plan', 'Plan')).toBeGreaterThan(score('plan', 'Pale Lantern'));
    expect(score('plan', 'Plan for later')).toBeGreaterThan(score('plan', 'Airplane'));
    expect(score('wp', 'Work Plan')).toBeGreaterThan(score('wp', 'Swap'));
  });

  it('ignores case and spaces in the query', () => {
    expect(fuzzyMatch('WORK plan', 'work plan')).not.toBeNull();
  });

  it('still finds a word when a later word starts with the same letter', () => {
    const match = fuzzyMatch('new', 'My New Note');
    expect(match?.positions).toEqual([3, 4, 5]);
  });
});
