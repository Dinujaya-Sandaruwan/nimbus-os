import { describe, expect, it, vi } from 'vitest';

import { NO_FACTS } from '../../shared/markdown/facts';

import { isEmptyQuery, matchNote, parseQuery, runSearch, type SearchHit } from './engine';

describe('parseQuery', () => {
  it('splits words, phrases and filters', () => {
    expect(parseQuery('Alpha "two words" tag:#Work path:Daily file:plan -not')).toEqual({
      terms: ['alpha', 'two words', '-not'],
      tags: ['work'],
      paths: ['daily'],
      files: ['plan'],
      without: { tags: [], paths: [], files: [] },
    });
    expect(parseQuery('tag:"a b"').tags).toEqual(['a b']);
    expect(isEmptyQuery(parseQuery('   '))).toBe(true);
    expect(isEmptyQuery(parseQuery('""'))).toBe(true);
    expect(isEmptyQuery(parseQuery('x'))).toBe(false);
  });
});

const hit = (raw: string, text: string | null, rel = 'Note.md', tags: string[] = []) =>
  matchNote(parseQuery(raw), rel, text, { ...NO_FACTS, tags });

describe('matchNote', () => {
  it('needs every word, on any line, in any case', () => {
    expect(hit('one TWO', 'one\nnothing\nTwo')?.count).toBe(2);
    expect(hit('one three', 'one\ntwo')).toBeNull();
  });

  it('looks in the note’s name too', () => {
    expect(hit('plan', 'text', 'Big Plan.md')).toMatchObject({ rel: 'Big Plan.md', count: 0 });
  });

  it('points at the lines, marking the words', () => {
    const found = hit('foo', 'a\n  some foo here\nb foo foo');
    expect(found?.snippets[0]).toEqual({ line: 1, text: 'some foo here', ranges: [[5, 8]] });
    expect(found?.snippets[1]?.ranges).toEqual([
      [2, 5],
      [6, 9],
    ]);
  });

  it('shows a line as it reads, unless the match is in its markup', () => {
    const found = hit('foo', '### The **foo** one');
    expect(found?.snippets[0]).toEqual({ line: 0, text: 'The foo one', ranges: [[4, 7]] });
    expect(hit('example', '[site](https://example.com)')?.snippets[0]?.text).toBe(
      '[site](https://example.com)',
    );
  });

  it('shows a tag’s lines when found by the tag, marking only that tag', () => {
    const found = hit('tag:work', 'Intro\nSome #workshop\nThe #work/deep bit\nAnd #work', 'N.md', [
      'work',
    ]);
    expect(found?.count).toBe(2);
    expect(found?.snippets).toEqual([
      { line: 2, text: 'The #work/deep bit', ranges: [[4, 9]] },
      { line: 3, text: 'And #work', ranges: [[4, 9]] },
    ]);
  });

  it('shows how a note starts when filters found it and there’s no line to point at', () => {
    const text = '---\ntags: [work]\n---\n\n## The **start**\nMore';
    expect(hit('path:daily', text, 'Daily/1.md')?.snippets).toEqual([
      { line: 4, text: 'The start', ranges: [] },
    ]);
    expect(hit('tag:work', text, 'N.md', ['work'])?.snippets[0]?.line).toBe(4);
    expect(hit('path:daily', '', 'Daily/1.md')?.snippets).toEqual([]);
  });

  it('shows no more than a few lines, while counting them all', () => {
    const found = hit('x', Array(9).fill('x').join('\n'));
    expect(found?.snippets).toHaveLength(3);
    expect(found?.count).toBe(9);
  });

  it('cuts a long line down around the match', () => {
    const line = `${'a '.repeat(200)}needle${' b'.repeat(200)}`;
    const snippet = hit('needle', line)?.snippets[0];
    expect(snippet?.text.length).toBeLessThan(190);
    const [from, to] = snippet?.ranges[0] ?? [0, 0];
    expect(snippet?.text.slice(from, to)).toBe('needle');
  });

  it('takes tag filters to include tags below them', () => {
    expect(hit('tag:work', '', 'N.md', ['Work/Deep'])).not.toBeNull();
    expect(hit('tag:work', '', 'N.md', ['workshop'])).toBeNull();
    expect(hit('tag:work foo', 'foo', 'N.md', ['work'])?.count).toBe(1);
  });

  it('filters by path and file', () => {
    expect(hit('path:daily', '', 'Daily/1.md')).not.toBeNull();
    expect(hit('path:daily', '', 'Other/1.md')).toBeNull();
    expect(hit('file:one', '', 'Daily/One.md')).not.toBeNull();
    expect(hit('file:daily', '', 'Daily/One.md')).toBeNull();
  });

  it('leaves out notes with an excluded word', () => {
    expect(hit('foo -bar', 'foo bar')).toBeNull();
    expect(hit('foo -bar', 'foo')).not.toBeNull();
  });

  it('can still match an unread note on its name, without lines to show', () => {
    expect(hit('plan', null, 'Plan.md')).toEqual({ rel: 'Plan.md', snippets: [], count: 0 });
    expect(hit('words', null, 'Plan.md')).toBeNull();
  });
});

describe('filters with a dash', () => {
  it('leaves out notes under a tag, path or name', () => {
    expect(hit('foo -tag:#work', 'foo', 'N.md', ['Work/Deep'])).toBeNull();
    expect(hit('foo -tag:work', 'foo', 'N.md', ['workshop'])).not.toBeNull();
    expect(hit('foo -path:daily', 'foo', 'Daily/1.md')).toBeNull();
    expect(hit('foo -path:daily', 'foo', 'Other/1.md')).not.toBeNull();
    expect(hit('foo -file:"big plan"', 'foo', 'Big Plan.md')).toBeNull();
    expect(hit('foo -file:plan', 'foo', 'Plan/Other.md')).not.toBeNull();
  });

  it('counts as a query with nothing else', () => {
    expect(isEmptyQuery(parseQuery('-tag:a'))).toBe(false);
    expect(hit('-path:daily', 'foo', 'Other/1.md')).not.toBeNull();
  });
});

describe('runSearch', () => {
  it('finds across notes, and tells what it has searched', async () => {
    const texts: Record<string, string> = { 'a.md': 'yes', 'b.md': 'no', 'c.md': 'yes' };
    const onHits = vi.fn<(hits: readonly SearchHit[], searched: number) => void>();
    await runSearch({
      query: parseQuery('yes'),
      notes: Object.keys(texts),
      textOf: (rel) => texts[rel] ?? null,
      factsOf: () => undefined,
      onHits,
      isCancelled: () => false,
    });
    const [hits, searched] = onHits.mock.lastCall ?? [];
    expect(hits?.map((found) => found.rel)).toEqual(['a.md', 'c.md']);
    expect(searched).toBe(3);
  });

  it('stops quietly when cancelled', async () => {
    const onHits = vi.fn();
    await runSearch({
      query: parseQuery('x'),
      notes: ['a.md'],
      textOf: () => 'x',
      factsOf: () => undefined,
      onHits,
      isCancelled: () => true,
    });
    expect(onHits).not.toHaveBeenCalled();
  });
});
