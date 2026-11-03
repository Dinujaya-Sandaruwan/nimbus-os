import { describe, expect, it } from 'vitest';

import { count, noteStats } from './stats';

describe('noteStats', () => {
  it('counts words and characters', () => {
    expect(noteStats('One two\nthree')).toEqual({ words: 3, characters: 13, minutes: 1 });
  });

  it('leaves out the properties at the top', () => {
    expect(noteStats('---\ntags: [a, b]\ntitle: x\n---\nJust this').words).toBe(2);
    expect(noteStats('---\nkey: v\n---').characters).toBe(0);
  });

  it('keeps contractions and hyphenated words whole, and ignores markup', () => {
    expect(noteStats("It's well-known, **really** - # yes").words).toBe(4);
  });

  it('counts each letter of a language written without spaces', () => {
    expect(noteStats('日本語 and more').words).toBe(5);
  });

  it('has nothing to say about an empty note', () => {
    expect(noteStats('')).toEqual({ words: 0, characters: 0, minutes: 0 });
  });

  it('rounds reading time, but never down to no time', () => {
    expect(noteStats('word').minutes).toBe(1);
    expect(noteStats('word '.repeat(1100)).minutes).toBe(5);
  });
});

describe('count', () => {
  it('says one or many, with thousands marked as the reader expects', () => {
    expect(count(1, 'word')).toBe('1 word');
    expect(count(0, 'word')).toBe('0 words');
    expect(count(2000, 'word')).toBe(new Intl.NumberFormat().format(2000) + ' words');
  });
});
