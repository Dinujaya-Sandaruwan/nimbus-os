/** Adding, naming and removing layouts on a master. */
import { newId } from '../../shared/model/ids';
import type { Deck, Layout, ShapeElement } from '../../shared/model/types';
import { emptyText } from '../../shared/model/defaults';

export function addLayout(deck: Deck, masterId: string): { deck: Deck; id: string } {
  const master = deck.masters.find((each) => each.id === masterId);
  const title = master?.elements.find((each) => each.ph?.type === 'title');
  const id = newId('layout');
  const layout: Layout = {
    id,
    masterId,
    name: 'Custom Layout',
    elements: title ? [{ ...title, id: newId() }] : [],
  };
  return { deck: { ...deck, layouts: [...deck.layouts, layout] }, id };
}

/** Whether a layout can go: slides can't be left without one, nor a master. */
export function canDeleteLayout(deck: Deck, id: string): boolean {
  const layout = deck.layouts.find((each) => each.id === id);
  if (!layout) return false;
  if (deck.slides.some((slide) => slide.layoutId === id)) return false;
  return deck.layouts.filter((each) => each.masterId === layout.masterId).length > 1;
}

export function deleteLayout(deck: Deck, id: string): Deck {
  return canDeleteLayout(deck, id)
    ? { ...deck, layouts: deck.layouts.filter((each) => each.id !== id) }
    : deck;
}

export function renameLayout(deck: Deck, id: string, name: string): Deck {
  return {
    ...deck,
    layouts: deck.layouts.map((each) => (each.id === id ? { ...each, name } : each)),
  };
}

/** A text placeholder for a layout, with an index none of its others have. */
export function newTextPlaceholder(layout: Layout, size: { w: number; h: number }): ShapeElement {
  const indexes = layout.elements.map((each) => each.ph?.idx ?? 0);
  const idx = Math.max(9, ...indexes) + 1;
  return {
    id: newId(),
    kind: 'shape',
    name: `Text Placeholder ${String(idx)}`,
    x: size.w * 0.25,
    y: size.h * 0.35,
    w: size.w * 0.5,
    h: size.h * 0.3,
    ph: { type: 'body', idx },
    ownBox: true,
    geom: { prst: 'rect' },
    text: emptyText(),
  };
}
