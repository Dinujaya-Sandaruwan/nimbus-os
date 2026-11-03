import { describe, expect, it } from 'vitest';

import { fuzzyMatch, matchWords } from './fuzzy';

describe('matchWords', () => {
  it('finds words in any order, and marks each', () => {
    expect(matchWords('plan project', 'Project plan')?.positions).toEqual([
      0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11,
    ]);
  });

  it('wants every word', () => {
    expect(matchWords('plan budget', 'Project plan')).toBeNull();
  });

  it('puts the words in the order written first', () => {
    const written = matchWords('project plan', 'Project plan');
    const reversed = matchWords('plan project', 'Project plan');
    expect(written?.score).toBeGreaterThan(reversed?.score ?? Infinity);
  });

  it('is the plain match for one word', () => {
    expect(matchWords('pln', 'Plan')).toEqual(fuzzyMatch('pln', 'Plan'));
    expect(matchWords('nlp', 'Plan')).toBeNull();
  });
});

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
