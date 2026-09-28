import { describe, expect, it } from 'vitest';

import {
  findSpecials,
  optionDisabled,
  optionsSummary,
  remember,
  replaceSpecials,
  typeCode,
} from './findDialog';
import { FIND_DEFAULTS } from './search';

describe('the Find and Replace dialog', () => {
  it('keeps each search once, newest first, twenty at most', () => {
    const list: string[] = [];
    for (let i = 0; i < 25; i++) remember(list, `word${i}`);
    remember(list, 'word10');
    remember(list, '');
    expect(list).toHaveLength(20);
    expect(list.slice(0, 2)).toEqual(['word10', 'word24']);
  });

  it('sums up the options that are set, the direction first', () => {
    expect(optionsSummary(FIND_DEFAULTS, 'all')).toBe('');
    expect(optionsSummary({ ...FIND_DEFAULTS, matchCase: true, wholeWords: true }, 'down')).toBe(
      'Search Down, Match Case, Whole Words',
    );
  });

  it('greys out the other options while wildcards are on', () => {
    const wild = { ...FIND_DEFAULTS, wildcards: true };
    expect(optionDisabled('matchCase', wild)).toBe(true);
    expect(optionDisabled('wildcards', wild)).toBe(false);
    expect(optionDisabled('matchCase', FIND_DEFAULTS)).toBe(false);
  });

  it('offers the codes each field and mode takes', () => {
    const codes = (list: ReturnType<typeof findSpecials>) => list.map((entry) => entry?.[1]);
    expect(codes(findSpecials(false))).toContain('^p');
    expect(codes(findSpecials(true))).not.toContain('^p');
    expect(codes(findSpecials(true))).toContain('<');
    expect(codes(replaceSpecials(false))).toContain('^&');
    expect(codes(replaceSpecials(true))).toContain('\\');
  });

  it('types a code over the selected text of a field', () => {
    expect(typeCode('one two', 4, 7, '^p')).toEqual({ value: 'one ^p', caret: 6 });
    expect(typeCode('ab', 1, 1, '[-]')).toEqual({ value: 'a[-]b', caret: 4 });
  });
});
