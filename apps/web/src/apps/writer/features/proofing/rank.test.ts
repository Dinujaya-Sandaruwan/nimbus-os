import { describe, expect, it } from 'vitest';

import { editDistance, rankSuggestions } from './rank';

describe('editDistance', () => {
  it('counts a swap of neighbouring letters as one slip', () => {
    expect(editDistance('wrods', 'words')).toBe(1);
    expect(editDistance('wrods', 'prods')).toBe(1);
    expect(editDistance('teh', 'the')).toBe(1);
  });

  it('counts missing, extra and wrong letters', () => {
    expect(editDistance('wods', 'words')).toBe(1);
    expect(editDistance('wordss', 'words')).toBe(1);
    expect(editDistance('cat', 'dog')).toBe(3);
    expect(editDistance('', 'abc')).toBe(3);
  });
});

describe('rankSuggestions', () => {
  it('puts the word the typist most likely meant first', () => {
    expect(rankSuggestions('wrods', ['prods', 'woods', 'rods', 'words'])[0]).toBe('words');
    expect(rankSuggestions('recieve', ['relieve', 'receive'])[0]).toBe('receive');
  });

  it('prefers the same first letter between equally close words', () => {
    expect(rankSuggestions('wrods', ['prods', 'woods'])).toEqual(['woods', 'prods']);
  });

  it('keeps the speller order on a tie', () => {
    expect(rankSuggestions('bat', ['bad', 'bag', 'ban'])).toEqual(['bad', 'bag', 'ban']);
  });

  it('ignores capitals when comparing', () => {
    expect(rankSuggestions('Teh', ['Ten', 'The'])[0]).toBe('The');
  });
});
