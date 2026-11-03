import { describe, expect, it } from 'vitest';

import { excerpt, findMentions, linkSpans } from './context';

const lit = (line: string, targets: string[]) =>
  linkSpans(line, new Set(targets)).map(({ from, to }) => line.slice(from, to));

describe('linkSpans', () => {
  it('finds a wikilink however it’s dressed', () => {
    expect(lit('a [[Plan]] b [[plan|the plan]] c [[Plan#Top]] d [[Other]]', ['Plan'])).toEqual([
      '[[Plan]]',
      '[[plan|the plan]]',
      '[[Plan#Top]]',
    ]);
  });

  it('finds a Markdown link, escapes and all', () => {
    expect(lit('see [it](My%20Plan.md#top) now', ['My Plan'])).toEqual(['[it](My%20Plan.md#top)']);
  });

  it('survives a stray percent sign', () => {
    expect(lit('[[50% done]]', ['50% done'])).toEqual(['[[50% done]]']);
  });
});

describe('excerpt', () => {
  it('leaves a short line whole, without its indent', () => {
    expect(excerpt('   short [[a]]', [{ from: 9, to: 14 }])).toEqual({
      text: 'short [[a]]',
      spans: [{ from: 6, to: 11 }],
    });
  });

  it('cuts a long line around the first span, at a word', () => {
    const before = 'word '.repeat(40);
    const line = `${before}[[Plan]]${' more'.repeat(40)}`;
    const { text, spans } = excerpt(line, [{ from: before.length, to: before.length + 8 }]);
    expect(text.startsWith('…word')).toBe(true);
    expect(text.endsWith('…')).toBe(true);
    expect(text.length).toBeLessThanOrEqual(142);
    expect(text.slice(spans[0]?.from, spans[0]?.to)).toBe('[[Plan]]');
  });

  it('drops spans that fall outside what’s shown', () => {
    const line = `[[a]] ${'x'.repeat(300)} [[b]]`;
    expect(
      excerpt(line, [
        { from: 0, to: 5 },
        { from: 307, to: 312 },
      ]).spans,
    ).toEqual([{ from: 0, to: 5 }]);
  });
});

describe('findMentions', () => {
  const words = (text: string, names: string[]) =>
    findMentions(text, names).map(({ row, from, to }) => row.slice(from, to));

  it('matches a name as a word of its own, in any case', () => {
    expect(words('My plan. PLAN! planning airplane', ['Plan'])).toEqual(['plan', 'PLAN']);
  });

  it('knows letters beyond English are letters', () => {
    expect(words('plané plan', ['plan'])).toEqual(['plan']);
  });

  it('takes the longest name that fits, including aliases', () => {
    expect(words('the big plan and bp', ['plan', 'big plan', 'bp'])).toEqual(['big plan', 'bp']);
  });

  it('leaves out what’s already a link, code, an address or a tag', () => {
    const text = '[[Plan]] [x](Plan.md) [plan](y.md) `plan` https://a.io/plan #plan';
    expect(words(text, ['plan'])).toEqual([]);
  });

  it('leaves out properties and code blocks, but keeps the right line numbers', () => {
    const text = '---\ntitle: plan\n---\nplan\n```\nplan\n```\nplan';
    expect(findMentions(text, ['plan']).map(({ line }) => line)).toEqual([3, 7]);
  });

  it('copes with names that look like patterns', () => {
    expect(words('c++ (draft) c', ['c++', '(draft)'])).toEqual(['c++', '(draft)']);
  });

  it('ignores names of one letter, which would be everywhere', () => {
    expect(words('a b c', ['a'])).toEqual([]);
  });
});
