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
