import { describe, expect, it } from 'vitest';

import { parseFrontmatter, propertyList } from './frontmatter';

const read = (yaml: string) =>
  parseFrontmatter(`---\n${yaml}\n---`.split('\n'))?.properties ?? null;

describe('parseFrontmatter', () => {
  it('reads plain, quoted and empty values', () => {
    expect(read("title: Hello\nsub: \"a: b\"\nalt: 'it''s'\nnone:")).toEqual([
      { key: 'title', value: 'Hello' },
      { key: 'sub', value: 'a: b' },
      { key: 'alt', value: "it's" },
      { key: 'none', value: null },
    ]);
  });

  it('reads lists in both forms', () => {
    expect(read('tags: [one, "two, more", three]\nmore:\n  - a\n  - "b"\nflat:\n- c')).toEqual([
      { key: 'tags', value: ['one', 'two, more', 'three'] },
      { key: 'more', value: ['a', 'b'] },
      { key: 'flat', value: ['c'] },
    ]);
  });

  it('keeps a wikilink value whole', () => {
    expect(read('up: "[[Parent]]"\nrel: [[Other]]')).toEqual([
      { key: 'up', value: '[[Parent]]' },
      { key: 'rel', value: '[[Other]]' },
    ]);
  });

  it('keeps blocks of text and nested values as text instead of dropping them', () => {
    expect(read('body: |\n  line one\n  line two\nmap:\n  a: 1\n  b: 2')).toEqual([
      { key: 'body', value: 'line one\nline two', complex: true },
      { key: 'map', value: 'a: 1\nb: 2', complex: true },
    ]);
  });

  it('skips comments', () => {
    expect(read('# comment\na: 1 # trailing')).toEqual([{ key: 'a', value: '1' }]);
  });

  it('needs the closing line', () => {
    expect(parseFrontmatter(['---', 'a: 1'])).toBeNull();
    expect(parseFrontmatter(['a: 1', '---'])).toBeNull();
  });
});

describe('propertyList', () => {
  it('turns any value into a list', () => {
    expect(propertyList(null)).toEqual([]);
    expect(propertyList('a')).toEqual(['a']);
    expect(propertyList(['a', 'b'])).toEqual(['a', 'b']);
  });
});
