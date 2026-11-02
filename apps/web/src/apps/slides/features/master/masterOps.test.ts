import { describe, expect, it } from 'vitest';

import { blankDeck } from '../../shared/model/defaults';
import { THEMES } from '../../shared/model/themes';

import {
  addLayout,
  canDeleteLayout,
  deleteLayout,
  newTextPlaceholder,
  renameLayout,
} from './masterOps';

const [def] = THEMES;
if (!def) throw new Error('No themes.');
const { theme } = def;

describe('master ops', () => {
  it('adds a layout with the master title', () => {
    const deck = blankDeck(theme);
    const masterId = deck.masters[0]?.id ?? '';
    const { deck: next, id } = addLayout(deck, masterId);
    const layout = next.layouts.find((each) => each.id === id);
    expect(layout?.masterId).toBe(masterId);
    expect(layout?.elements[0]?.ph?.type).toBe('title');
  });

  it('refuses to delete a layout slides are using', () => {
    const deck = blankDeck(theme);
    const used = deck.slides[0]?.layoutId ?? '';
    expect(canDeleteLayout(deck, used)).toBe(false);
    expect(deleteLayout(deck, used)).toBe(deck);
  });

  it('deletes and renames an unused layout', () => {
    const deck = blankDeck(theme);
    const spare = deck.layouts.find((each) => each.id !== deck.slides[0]?.layoutId);
    if (!spare) throw new Error('Expected a spare layout.');
    expect(renameLayout(deck, spare.id, 'Mine').layouts.find((l) => l.id === spare.id)?.name).toBe(
      'Mine',
    );
    expect(deleteLayout(deck, spare.id).layouts).toHaveLength(deck.layouts.length - 1);
  });

  it('gives a new placeholder an index of its own', () => {
    const deck = blankDeck(theme);
    const layout = deck.layouts[0];
    if (!layout) throw new Error('Expected a layout.');
    const one = newTextPlaceholder(layout, deck.size);
    const two = newTextPlaceholder({ ...layout, elements: [...layout.elements, one] }, deck.size);
    expect(two.ph?.idx).toBe((one.ph?.idx ?? 0) + 1);
  });
});
