import { describe, expect, it } from 'vitest';

import { anchorOf, comparePoints, leavesOf, nodeAt, pathOf, rangeOf } from './locator';

describe('locator', () => {
  const doc = new DOMParser().parseFromString(
    '<!doctype html><body><p>Alpha <em>beta</em></p>\n<p>Gamma</p><img src="x"></body>',
    'text/html',
  );

  it('round-trips a path to a node', () => {
    const em = doc.querySelector('em')?.firstChild as Node;
    const path = pathOf(doc.body, em)!;
    expect(nodeAt(doc.body, path)).toBe(em);
  });

  it('lists text and pictures, skipping whitespace', () => {
    expect(leavesOf(doc.body).map((n) => n.nodeName)).toEqual(['#text', '#text', '#text', 'IMG']);
  });

  it('round-trips a range through an anchor', () => {
    const range = doc.createRange();
    const gamma = doc.querySelectorAll('p')[1]?.firstChild as Node;
    range.setStart(gamma, 1);
    range.setEnd(gamma, 4);
    const anchor = anchorOf(doc.body, range);
    expect(anchor).not.toBeNull();
    expect(rangeOf(doc, anchor!)?.toString()).toBe('amm');
  });

  it('orders points by document position', () => {
    expect(comparePoints({ path: '0/1', offset: 0 }, { path: '2', offset: 0 })).toBeLessThan(0);
    expect(comparePoints({ path: '3', offset: 5 }, { path: '3', offset: 2 })).toBeGreaterThan(0);
  });
});
