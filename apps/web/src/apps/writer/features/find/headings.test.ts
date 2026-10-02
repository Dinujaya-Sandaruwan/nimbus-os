import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  headingAt,
  headingsWithMatches,
  hasSubheadings,
  outline,
  shownFor,
  shownHeadings,
} from './headings';

function docOf(paragraphs: [style: string, text: string][]) {
  const blank = createDocument({ locale: 'en-US' });
  return blank.type.create(
    blank.attrs,
    paragraphs.map(([style, text]) =>
      schema.nodes.paragraph.create({ style }, text ? schema.text(text) : null),
    ),
  );
}

const doc = docOf([
  ['Normal', 'Intro'],
  ['Heading1', 'One'],
  ['Normal', 'body'],
  ['Heading2', 'One.a'],
  ['Heading3', 'One.a.i'],
  ['Heading2', ''],
  ['Heading1', 'Two'],
  ['Normal', 'end'],
]);
const items = outline(doc);

describe('outline', () => {
  it('lists the headings with text, with the section each heads', () => {
    expect(items.map((item) => [item.level, item.text])).toEqual([
      [1, 'One'],
      [2, 'One.a'],
      [3, 'One.a.i'],
      [1, 'Two'],
    ]);
    expect(items[0]?.end).toBe(items[3]?.pos);
    expect(items[3]?.end).toBe(doc.content.size);
    expect(hasSubheadings(items, 0)).toBe(true);
    expect(hasSubheadings(items, 2)).toBe(false);
  });

  it('hides what a collapsed heading holds, and levels past the one shown', () => {
    expect(shownHeadings(items, new Set())).toEqual([0, 1, 2, 3]);
    expect(shownHeadings(items, new Set([1]))).toEqual([0, 1, 3]);
    expect(shownHeadings(items, new Set([0]))).toEqual([0, 3]);
    expect(shownHeadings(items, new Set(), 1)).toEqual([0, 3]);
  });

  it('finds the heading over a position, or the shown one standing for it', () => {
    expect(headingAt(items, 2)).toBe(-1);
    const body = (items[0]?.pos ?? 0) + 8;
    expect(headingAt(items, body)).toBe(0);
    const deep = (items[2]?.pos ?? 0) + 2;
    expect(shownFor(items, [0, 3], headingAt(items, deep))).toBe(0);
    expect(shownFor(items, [0, 3], -1)).toBe(-1);
  });

  it('marks the headings over search results', () => {
    const deep = (items[2]?.pos ?? 0) + 2;
    expect([...headingsWithMatches(items, [0, 1, 2, 3], [{ from: deep }])]).toEqual([2]);
    expect([...headingsWithMatches(items, [0, 3], [{ from: deep }, { from: 1 }])]).toEqual([0]);
  });
});
