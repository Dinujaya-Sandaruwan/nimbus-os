import { describe, expect, it } from 'vitest';

import { schema } from '../model/schema';

import { wordAt } from './word';

describe('wordAt', () => {
  const doc = schema.nodes.doc.create(null, [
    schema.nodes.paragraph.create(null, [
      schema.text('plain '),
      schema.text('don’t', [schema.marks.bold.create()]),
      schema.nodes.tab.create(),
      schema.text('x'),
    ]),
  ]);

  it('finds the word around a position, across marks', () => {
    expect(wordAt(doc.resolve(3))).toEqual({ from: 1, to: 6 });
    expect(wordAt(doc.resolve(9))).toEqual({ from: 7, to: 12 });
  });

  it('stops at a tab, and finds none between words', () => {
    expect(wordAt(doc.resolve(13))).toEqual({ from: 13, to: 14 });
    expect(wordAt(doc.resolve(12))).toEqual({ from: 7, to: 12 });
    const spaced = schema.nodes.doc.create(null, [
      schema.nodes.paragraph.create(null, [schema.text('a  b')]),
    ]);
    expect(wordAt(spaced.resolve(3))).toBeNull();
  });
});
