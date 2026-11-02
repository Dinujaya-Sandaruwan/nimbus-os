import { describe, expect, it } from 'vitest';

import { blankDeck, para } from './defaults';
import { promptOf } from './resolve';
import type { Deck, Placeholder } from './types';

/** A deck whose first slide's layout has the given text in its placeholder of that type. */
function withLayoutText(type: Placeholder['type'], text: string): Deck {
  const deck = blankDeck();
  const layoutId = deck.slides[0]?.layoutId;
  return {
    ...deck,
    layouts: deck.layouts.map((layout) =>
      layout.id === layoutId
        ? {
            ...layout,
            elements: layout.elements.map((element) =>
              element.kind === 'shape' && element.ph?.type === type && element.text
                ? { ...element, text: { ...element.text, paras: [para(text)] } }
                : element,
            ),
          }
        : layout,
    ),
  };
}

describe('promptOf', () => {
  const placeholderOf = (deck: Deck, type: Placeholder['type']): Placeholder => {
    const ph = deck.slides[0]?.elements.find((element) => element.ph?.type === type)?.ph;
    if (!ph) throw new Error(`Expected a ${type} placeholder.`);
    return ph;
  };
  const prompt = (deck: Deck, type: Placeholder['type']): string => {
    const slide = deck.slides[0];
    if (!slide) throw new Error('Expected a slide.');
    return promptOf(deck, slide, placeholderOf(deck, type));
  };

  it('asks for a title and text on a slide, not for the master to be edited', () => {
    const deck = blankDeck();
    expect(prompt(deck, 'ctrTitle')).toBe('Click to add title');
    expect(prompt(deck, 'subTitle')).toBe('Click to add subtitle');
  });

  it('keeps a prompt the layout wrote for itself', () => {
    const deck = withLayoutText('ctrTitle', 'Name of the talk');
    expect(prompt(deck, 'ctrTitle')).toBe('Name of the talk');
  });
});
