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

  it('leaves code and diagrams out of the words, but not out of the characters', () => {
    const fenced = 'One\n```mermaid\nflowchart LR\n  A[Start] --> B\n```\ntwo';
    expect(noteStats(fenced).words).toBe(2);
    expect(noteStats(fenced).characters).toBe(fenced.length);
    expect(noteStats('One\n~~~~\nx y\n~~~\nz\n~~~~\ntwo').words).toBe(2);
    expect(noteStats('One\n```\nleft open').words).toBe(1);
  });

  it('leaves formulas out of the words, and takes money as money', () => {
    expect(noteStats('One $x^2 + y$ two').words).toBe(2);
    expect(noteStats('One\n$$\n\\frac{a}{b}\n$$\ntwo\n$$ c + d $$').words).toBe(2);
    expect(noteStats('Pay $5 and $6 today').words).toBe(5);
    expect(noteStats('A stray\n$$\nstays text').words).toBe(4);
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
