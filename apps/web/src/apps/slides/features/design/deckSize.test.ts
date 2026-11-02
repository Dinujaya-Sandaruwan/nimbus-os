import { describe, expect, it } from 'vitest';

import { blankDeck } from '../../shared/model/defaults';
import { THEMES } from '../../shared/model/themes';
import type { Deck, SlideElement } from '../../shared/model/types';

import { resizeDeck } from './deckSize';

const [def] = THEMES;
if (!def) throw new Error('No themes.');
const { theme } = def;

function deckWith(element: SlideElement): Deck {
  const deck = blankDeck(theme);
  return {
    ...deck,
    slides: deck.slides.map((slide) => ({ ...slide, elements: [element] })),
  };
}

const box = { id: 'x', name: 'x', x: 96, y: 54, w: 96, h: 96 };

describe('resizeDeck', () => {
  it('stretches a shape with the slide', () => {
    const deck = deckWith({ ...box, kind: 'shape', geom: { prst: 'rect' } });
    const [element] = resizeDeck(deck, { w: 720, h: 540 }).slides[0]?.elements ?? [];
    expect(element?.x).toBeCloseTo(72);
    expect(element?.w).toBeCloseTo(72);
    expect(element?.h).toBeCloseTo(96);
  });

  it('keeps a picture its own shape', () => {
    const deck = deckWith({ ...box, kind: 'picture', media: 'm' });
    const [element] = resizeDeck(deck, { w: 720, h: 540 }).slides[0]?.elements ?? [];
    expect(element?.w).toBeCloseTo(72);
    expect(element?.h).toBeCloseTo(72);
  });

  it('takes placeholders along with their layouts', () => {
    const deck = blankDeck(theme);
    const next = resizeDeck(deck, { w: 720, h: 540 });
    const before = deck.slides[0]?.elements[0];
    const after = next.slides[0]?.elements[0];
    expect(next.size).toEqual({ w: 720, h: 540 });
    expect(after?.w).toBeCloseTo((before?.w ?? 0) * 0.75);
  });
});
