import { describe, expect, it } from 'vitest';

import { blankDeck } from '../../shared/model/defaults';
import { THEMES } from '../../shared/model/themes';

import { applyFooters, footersOf } from './footers';

const [def] = THEMES;
if (!def) throw new Error('No themes.');
const { theme } = def;

describe('applyFooters', () => {
  const deck = blankDeck(theme);
  const slide = deck.slides[0];
  if (!slide) throw new Error('Expected a slide.');
  const ids = new Set([slide.id]);
  const full = { date: '2 Nov', footer: 'Acme', number: true, skipTitle: false };

  it('adds what was asked for, and reads it back', () => {
    const next = applyFooters(deck, ids, full).slides[0];
    expect(next?.elements).toHaveLength(slide.elements.length + 3);
    expect(footersOf(next)).toEqual(full);
    const number = next?.elements.find((each) => each.ph?.type === 'sldNum');
    expect(number?.kind === 'shape' && number.text?.paras[0]?.runs[0]?.field).toBe('slidenum');
  });

  it('takes away what is no longer asked for', () => {
    const once = applyFooters(deck, ids, full);
    const next = applyFooters(once, ids, { ...full, date: null, footer: null, number: false });
    expect(next.slides[0]?.elements).toHaveLength(slide.elements.length);
  });

  it('can leave the title slide out', () => {
    const titled = {
      ...deck,
      layouts: deck.layouts.map((layout) =>
        layout.id === slide.layoutId ? { ...layout, type: 'title' } : layout,
      ),
    };
    const next = applyFooters(titled, ids, { ...full, skipTitle: true });
    expect(next.slides[0]?.elements).toHaveLength(slide.elements.length);
  });
});
