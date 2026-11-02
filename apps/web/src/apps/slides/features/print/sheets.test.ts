import { describe, expect, it } from 'vitest';

import { blankDeck } from '../../shared/model/defaults';
import { THEMES } from '../../shared/model/themes';
import type { Deck } from '../../shared/model/types';

import { DEFAULT_OPTIONS, paperFor, sheetsFor } from './sheets';

const [def] = THEMES;
if (!def) throw new Error('No themes.');
const { theme } = def;

function deckOf(count: number): Deck {
  const deck = blankDeck(theme);
  const [first] = deck.slides;
  if (!first) throw new Error('Expected a slide.');
  return {
    ...deck,
    slides: Array.from({ length: count }, (_, index) => ({
      ...first,
      id: `s${String(index)}`,
      ...(index === 1 ? { hidden: true } : {}),
    })),
  };
}

describe('sheetsFor', () => {
  it('leaves hidden slides out unless asked, keeping the slides’ own numbers', () => {
    const deck = deckOf(3);
    const sheets = sheetsFor(deck, DEFAULT_OPTIONS, null);
    expect(sheets.map((sheet) => sheet.slides[0]?.number)).toEqual([1, 3]);
    expect(sheetsFor(deck, { ...DEFAULT_OPTIONS, hidden: true }, null)).toHaveLength(3);
  });

  it('prints the current slide even if it is hidden', () => {
    const sheets = sheetsFor(deckOf(3), { ...DEFAULT_OPTIONS, range: 'current' }, 's1');
    expect(sheets.map((sheet) => sheet.slides[0]?.slide.id)).toEqual(['s1']);
  });

  it('groups handouts by the sheet', () => {
    const sheets = sheetsFor(deckOf(8), { ...DEFAULT_OPTIONS, layout: 'handout3' }, null);
    expect(sheets.map((sheet) => sheet.slides.length)).toEqual([3, 3, 1]);
  });

  it('sizes the paper to the slide only for full pages', () => {
    const deck = deckOf(1);
    expect(paperFor(deck, 'slides')).toMatchObject({ width: 960, height: 540 });
    expect(paperFor(deck, 'notes')).toMatchObject({ width: 816, height: 1056 });
  });
});
