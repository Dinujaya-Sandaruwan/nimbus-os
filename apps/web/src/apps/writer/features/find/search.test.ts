import type { Node as PMNode } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  docText,
  FIND_DEFAULTS,
  findAll,
  findPattern,
  nextMatch,
  replacementText,
  type FindOptions,
} from './search';

const { paragraph, tab, bookmark } = schema.nodes;

function docOf(...paragraphs: (string | PMNode[])[]): PMNode {
  const blank = createDocument({ locale: 'en-US' });
  return blank.type.create(
    blank.attrs,
    paragraphs.map((content) =>
      paragraph.create(
        { style: 'Normal' },
        typeof content === 'string' ? (content ? schema.text(content) : null) : content,
      ),
    ),
  );
}

const find = (doc: PMNode, query: string, options: Partial<FindOptions> = {}) =>
  findAll(doc, query, { ...FIND_DEFAULTS, ...options }).map((match) =>
    doc.textBetween(match.from, match.to, '¶'),
  );

describe('docText', () => {
  it('ends each paragraph with \\r and keeps each character’s place', () => {
    const doc = docOf('ab', [schema.text('c'), tab.create(), schema.text('d')]);
    const { text, starts, ends } = docText(doc);
    expect(text).toBe('ab\rc\td\r');
    expect(starts.slice(0, 4)).toEqual([1, 2, 3, 5]);
    // The first paragraph mark runs up to the second paragraph's text.
    expect(ends[2]).toBe(5);
  });

  it('passes over bookmarks, so a word they sit in is still found', () => {
    const doc = docOf([schema.text('he'), bookmark.create({ name: 'b' }), schema.text('llo')]);
    expect(find(doc, 'hello')).toEqual(['hello']);
  });
});

describe('findAll', () => {
  const doc = docOf('The cat scattered Cats.', 'catalogue cat');

  it('finds text in any case, or in the case typed', () => {
    expect(find(doc, 'cat')).toHaveLength(5);
    expect(find(doc, 'Cat', { matchCase: true })).toEqual(['Cat']);
  });

  it('finds whole words, prefixes and suffixes only when asked', () => {
    expect(find(doc, 'cat', { wholeWords: true })).toHaveLength(2);
    expect(find(doc, 'cat', { prefix: true })).toHaveLength(4);
    expect(find(docOf('scat cats'), 'cat', { suffix: true })).toEqual(['cat']);
  });

  it('reads Word’s ^ codes, finding across a paragraph mark', () => {
    expect(find(doc, 'Cats.^p')).toEqual(['Cats.¶']);
    expect(find(docOf('a1 b22'), '^#^#')).toEqual(['22']);
    expect(find(docOf('a^b'), '^^')).toHaveLength(1);
  });

  it('passes over spaces and punctuation when told to', () => {
    const text = docOf('re-use, re use');
    expect(find(text, 'reuse', { ignorePunct: true })).toEqual(['re-use']);
    expect(find(text, 'reuse', { ignoreSpace: true })).toEqual(['re use']);
    expect(find(text, 're use', { ignoreSpace: true, ignorePunct: true })).toHaveLength(2);
  });

  it('finds Word’s wildcard patterns, always in the case typed', () => {
    const text = docOf('sad sid Sod said, 1999 and 20 bells');
    expect(find(text, 's?d', { wildcards: true })).toEqual(['sad', 'sid']);
    expect(find(text, '<s*d>', { wildcards: true })).toEqual(['sad', 'sid', 'said']);
    expect(find(text, '[0-9]{4}', { wildcards: true })).toEqual(['1999']);
    expect(find(text, 'be[!a]l@s', { wildcards: true })).toEqual(['bells']);
  });

  it('gives no pattern for a wildcard pattern that isn’t valid', () => {
    expect(findPattern('[abc', { ...FIND_DEFAULTS, wildcards: true })).toBeNull();
    expect(findPattern('', FIND_DEFAULTS)).toBeNull();
    expect(findPattern('(a', FIND_DEFAULTS)).not.toBeNull();
  });
});

describe('nextMatch', () => {
  const matches = [3, 10, 20].map((from) => ({ from, to: from + 2, text: '', groups: [] }));

  it('goes to the next match, round to the first, and back up', () => {
    expect(nextMatch(matches, 5)).toBe(1);
    expect(nextMatch(matches, 25)).toBe(0);
    expect(nextMatch(matches, 15, true)).toBe(1);
    expect(nextMatch(matches, 2, true)).toBe(2);
    expect(nextMatch([], 2)).toBe(-1);
  });
});

describe('replacementText', () => {
  it('takes the case of what it replaces when Match Case is off', () => {
    const found = (text: string) => ({ from: 0, to: text.length, text, groups: [] });
    expect(replacementText('study', found('report'), FIND_DEFAULTS)).toBe('study');
    expect(replacementText('study', found('Report'), FIND_DEFAULTS)).toBe('Study');
    expect(replacementText('study', found('REPORT'), FIND_DEFAULTS)).toBe('STUDY');
    expect(replacementText('NASA', found('agency'), FIND_DEFAULTS)).toBe('NASA');
    expect(replacementText('an', found('A'), FIND_DEFAULTS)).toBe('An');
  });

  it('keeps the case typed under Match Case and Wildcards', () => {
    const found = { from: 0, to: 6, text: 'REPORT', groups: [] };
    expect(replacementText('study', found, { ...FIND_DEFAULTS, matchCase: true })).toBe('study');
    expect(replacementText('study', found, { ...FIND_DEFAULTS, wildcards: true })).toBe('study');
  });

  const match = { from: 0, to: 0, text: 'John Smith', groups: ['John', 'Smith'] };

  it('puts in what was found, Word’s ^ codes and wildcard groups', () => {
    expect(replacementText('[^&]^t^p', match, FIND_DEFAULTS)).toBe('[John Smith]\t\r');
    expect(replacementText('\\2, \\1', match, { ...FIND_DEFAULTS, wildcards: true })).toBe(
      'Smith, John',
    );
    expect(replacementText('\\2', match, FIND_DEFAULTS)).toBe('\\2');
  });
});
