import { describe, expect, it } from 'vitest';

import { blankDeck, textOf } from '../../shared/model/defaults';
import { THEMES } from '../../shared/model/themes';
import type { Deck, Run, ShapeElement, TextBody } from '../../shared/model/types';

import { findMatches, replaceMatches, spliceRuns, type FindOptions } from './findText';

const [def] = THEMES;
if (!def) throw new Error('No themes.');
const { theme } = def;

const body = (runs: Run[]): TextBody => ({ body: {}, paras: [{ runs }] });
const box = (id: string, text: TextBody): ShapeElement => ({
  id,
  name: id,
  kind: 'shape',
  x: 0,
  y: 0,
  w: 10,
  h: 10,
  geom: { prst: 'rect' },
  text,
});

function deckWith(...elements: ShapeElement[]): Deck {
  const deck = blankDeck(theme);
  return { ...deck, slides: deck.slides.map((slide) => ({ ...slide, elements })) };
}

const words = (query: string, extra: Partial<FindOptions> = {}): FindOptions => ({
  query,
  matchCase: false,
  wholeWord: false,
  ...extra,
});

const textIn = (deck: Deck, index = 0) => {
  const element = deck.slides[0]?.elements[index];
  return element?.kind === 'shape' ? element.text?.paras[0]?.runs : undefined;
};

describe('find', () => {
  it('finds words across runs, ignoring case unless told', () => {
    const deck = deckWith(box('a', body([{ text: 'Hel', bold: true }, { text: 'lo hello' }])));
    expect(findMatches(deck, words('hello'))).toHaveLength(2);
    expect(findMatches(deck, words('hello', { matchCase: true }))).toHaveLength(1);
  });

  it('matches whole words only when asked', () => {
    const deck = deckWith(box('a', body([{ text: 'cat catalog' }])));
    expect(findMatches(deck, words('cat'))).toHaveLength(2);
    expect(findMatches(deck, words('cat', { wholeWord: true }))).toHaveLength(1);
  });

  it('takes the query literally', () => {
    const deck = deckWith(box('a', body([{ text: 'a.b axb' }])));
    expect(findMatches(deck, words('a.b'))).toHaveLength(1);
  });

  it('finds nothing for nothing', () => {
    expect(findMatches(deckWith(box('a', textOf('x'))), words(''))).toEqual([]);
  });
});

describe('replace', () => {
  it('gives the new words the format of the first letter replaced', () => {
    const runs = spliceRuns([{ text: 'Hel', bold: true }, { text: 'lo there' }], 0, 5, 'Goodbye');
    expect(runs).toEqual([{ text: 'Goodbye', bold: true }, { text: ' there' }]);
  });

  it('replaces every match in a paragraph, keeping the rest', () => {
    const deck = deckWith(
      box('a', body([{ text: 'one two one' }])),
      box('b', body([{ text: 'one' }])),
    );
    const next = replaceMatches(deck, findMatches(deck, words('one')), 'three');
    expect(textIn(next)).toEqual([{ text: 'three two three' }]);
    expect(textIn(next, 1)).toEqual([{ text: 'three' }]);
  });

  it('replaces only what it is given', () => {
    const deck = deckWith(box('a', body([{ text: 'one one' }])));
    const [first] = findMatches(deck, words('one'));
    if (!first) throw new Error('Expected a match.');
    expect(textIn(replaceMatches(deck, [first], 'x'))).toEqual([{ text: 'x one' }]);
  });
});
