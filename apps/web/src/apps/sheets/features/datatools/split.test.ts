import { describe, expect, it } from 'vitest';

import {
  DEFAULT_DELIMITERS,
  guessBreaks,
  splitDelimited,
  splitFixed,
  type Delimiters,
} from './split';

const comma: Delimiters = { ...DEFAULT_DELIMITERS, tab: false, comma: true };

describe('splitDelimited', () => {
  it('cuts at each delimiter ticked, keeping empty fields', () => {
    expect(splitDelimited('a,b,,c', comma)).toEqual(['a', 'b', '', 'c']);
    expect(splitDelimited('a\tb;c', { ...DEFAULT_DELIMITERS, semicolon: true })).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(splitDelimited('a b', comma)).toEqual(['a b']);
    expect(splitDelimited('x|y|z', { ...comma, other: '|' })).toEqual(['x', 'y', 'z']);
  });

  it('keeps the spaces after a delimiter', () => {
    expect(splitDelimited('Smith, John', comma)).toEqual(['Smith', ' John']);
  });

  it('treats a run of delimiters as one when asked', () => {
    const space: Delimiters = { ...DEFAULT_DELIMITERS, tab: false, space: true };
    expect(splitDelimited('a   b', space)).toEqual(['a', '', '', 'b']);
    expect(splitDelimited('a   b', { ...space, consecutive: true })).toEqual(['a', 'b']);
    expect(splitDelimited('a, b', { ...space, comma: true, consecutive: true })).toEqual([
      'a',
      'b',
    ]);
  });

  it('keeps delimiters inside the text qualifier and drops the qualifiers', () => {
    expect(splitDelimited('"Smith, John",42', comma)).toEqual(['Smith, John', '42']);
    expect(splitDelimited('"say ""hi""",x', comma)).toEqual(['say "hi"', 'x']);
    expect(splitDelimited("'a,b',c", { ...comma, qualifier: "'" })).toEqual(['a,b', 'c']);
    expect(splitDelimited('"a,b",c', { ...comma, qualifier: null })).toEqual(['"a', 'b"', 'c']);
  });

  it('runs an unclosed qualifier to the end of the line', () => {
    expect(splitDelimited('x,"a,b', comma)).toEqual(['x', 'a,b']);
  });

  it('only reads a qualifier at the start of a field', () => {
    expect(splitDelimited('5" pipe,x', comma)).toEqual(['5" pipe', 'x']);
  });
});

describe('splitFixed', () => {
  it('cuts at the break lines and trims the padding', () => {
    expect(splitFixed('Ann   30 Rome', [6, 9])).toEqual(['Ann', '30', 'Rome']);
    expect(splitFixed('Ann', [6, 9])).toEqual(['Ann', '', '']);
    expect(splitFixed('abc', [])).toEqual(['abc']);
  });
});

describe('guessBreaks', () => {
  it('breaks where every line has a gap and some field starts', () => {
    expect(guessBreaks(['Ann   30  Rome', 'Bobby 4   Oslo', 'Cy    512 Pisa'])).toEqual([6, 10]);
  });

  it('proposes nothing for ragged text', () => {
    expect(guessBreaks(['one two', 'three four'])).toEqual([]);
  });
});
