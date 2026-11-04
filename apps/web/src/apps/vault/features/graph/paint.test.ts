import { describe, expect, it } from 'vitest';

import { around, labelOpacity, shownRadius } from './paint';
import { buildGraph, nodeRadius } from './simulation';

describe('labelOpacity', () => {
  it('fades names in as you zoom, gradually rather than all at once', () => {
    expect(labelOpacity(0.2, 0.6)).toBe(0);
    expect(labelOpacity(0.8, 0.6)).toBeCloseTo(0.5);
    expect(labelOpacity(2, 0.6)).toBe(1);
  });

  it('starts later when asked to', () => {
    expect(labelOpacity(0.8, 2)).toBe(0);
    expect(labelOpacity(2.5, 2)).toBe(1);
  });
});

describe('shownRadius', () => {
  const lonely = { degree: 0 };

  it('is the node’s own size when zoomed in', () => {
    expect(shownRadius(lonely, 2)).toBe(nodeRadius(lonely));
  });

  it('keeps a note visible when zoomed far out', () => {
    expect(shownRadius(lonely, 0.1) * 0.1).toBeCloseTo(2.5);
  });
});

describe('around', () => {
  it('is a node and whatever it links to, in either direction', () => {
    const inputs = ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id }));
    const graph = buildGraph(inputs, [
      ['a', 'b'],
      ['c', 'a'],
      ['c', 'd'],
    ]);
    const names = [...around(graph, graph.nodes[0]!)].map((node) => node.id);
    expect(names.sort()).toEqual(['a', 'b', 'c']);
  });
});
