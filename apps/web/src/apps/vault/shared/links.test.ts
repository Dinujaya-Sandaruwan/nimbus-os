import { describe, expect, it } from 'vitest';

import { buildLinkGraph, tagTree } from './links';
import { extractFacts, type NoteFacts } from './markdown/facts';

function graphOf(notes: Record<string, string>, attachments: string[] = []) {
  const facts = new Map<string, NoteFacts>(
    Object.entries(notes).map(([rel, text]) => [rel, extractFacts(text)]),
  );
  return buildLinkGraph([...Object.keys(notes), ...attachments], facts);
}

describe('buildLinkGraph', () => {
  const graph = graphOf(
    {
      'Home.md': 'Go [[Plan]] and [[Plan#Part|there]] and ![[pic.png]] and [[Ghost]] and [[Home]]',
      'Dir/Plan.md': 'Back to [[Home]] #work/deep #Work',
      'Other.md': '[[ghost]] #work',
    },
    ['pic.png'],
  );

  it('resolves outgoing links and keeps those that lead nowhere', () => {
    expect(graph.outgoing.get('Home.md')?.map((out) => out.to)).toEqual([
      'Dir/Plan.md',
      'Dir/Plan.md',
      'pic.png',
      null,
      'Home.md',
    ]);
  });

  it('lists who links to a note, once for each link, not itself', () => {
    expect(graph.backlinks.get('Dir/Plan.md')?.map((back) => back.from)).toEqual([
      'Home.md',
      'Home.md',
    ]);
    expect(graph.backlinks.get('Home.md')?.map((back) => back.from)).toEqual(['Dir/Plan.md']);
  });

  it('gathers unresolved links under one name whatever their case', () => {
    expect(graph.unresolved.get('ghost')?.from).toEqual(new Set(['Home.md', 'Other.md']));
  });

  it('counts a tag for its parents, ignoring case', () => {
    expect(graph.tags.get('work')).toEqual(new Set(['Dir/Plan.md', 'Other.md']));
    expect(graph.tags.get('work/deep')).toEqual(new Set(['Dir/Plan.md']));
  });
});

describe('tagTree', () => {
  it('nests tags, with counts', () => {
    const tree = tagTree(
      new Map([
        ['b', new Set(['1'])],
        ['a', new Set(['1', '2'])],
        ['a/x', new Set(['2'])],
      ]),
    );
    expect(tree).toMatchObject([
      { tag: 'a', count: 2, children: [{ tag: 'a/x', label: 'x', count: 1 }] },
      { tag: 'b', count: 1, children: [] },
    ]);
  });
});

describe('tagTree nesting', () => {
  const tree = (entries: Record<string, string[]>) =>
    tagTree(new Map(Object.entries(entries).map(([tag, notes]) => [tag, new Set(notes)])));

  it('makes a parent for a tag nothing uses on its own', () => {
    const [area] = tree({ 'area/work/deep': ['a.md'] });
    expect(area?.tag).toBe('area');
    expect(area?.children[0]?.tag).toBe('area/work');
    expect(area?.children[0]?.children[0]?.label).toBe('deep');
  });

  it('counts a note once however many tags under a parent it has', () => {
    const [area] = tree({ area: ['a.md'], 'area/x': ['a.md', 'b.md'], 'area/y': ['c.md'] });
    expect(area?.count).toBe(3);
    expect(area?.children.map(({ count }) => count)).toEqual([2, 1]);
  });

  it('sorts by name at every level, whatever order they come in', () => {
    const roots = tree({ 'b/z': ['1'], 'b/a': ['1'], 'a-b': ['1'], a: ['1'], 'a/c': ['1'] });
    expect(roots.map(({ tag }) => tag)).toEqual(['a', 'a-b', 'b']);
    expect(roots[2]?.children.map(({ label }) => label)).toEqual(['a', 'z']);
  });
});
