/** Changing a deck's slide size, taking everything on its slides along. */
import type { Deck, SlideElement } from '../../shared/model/types';
import { reflowDeck } from '../../shared/model/resolve';

function scaled(element: SlideElement, sx: number, sy: number): SlideElement {
  // Pictures and charts keep their shape, centred on where they'd have gone.
  const keeps = element.kind === 'picture' || element.kind === 'chart';
  const uniform = Math.min(sx, sy);
  const w = element.w * (keeps ? uniform : sx);
  const h = element.h * (keeps ? uniform : sy);
  const x = element.x * sx + (element.w * sx - w) / 2;
  const y = element.y * sy + (element.h * sy - h) / 2;
  const box = { x, y, w, h };
  if (element.kind === 'group')
    return {
      ...element,
      ...box,
      children: element.children.map((child) => scaled(child, sx, sy)),
    };
  if (element.kind === 'table')
    return {
      ...element,
      ...box,
      cols: element.cols.map((col) => col * sx),
      rows: element.rows.map((row) => ({ ...row, h: row.h * sy })),
    };
  return { ...element, ...box };
}

export function resizeDeck(deck: Deck, size: { w: number; h: number }): Deck {
  const sx = size.w / deck.size.w;
  const sy = size.h / deck.size.h;
  const each = (elements: SlideElement[]) => elements.map((element) => scaled(element, sx, sy));
  return reflowDeck({
    ...deck,
    size,
    masters: deck.masters.map((master) => ({ ...master, elements: each(master.elements) })),
    layouts: deck.layouts.map((layout) => ({ ...layout, elements: each(layout.elements) })),
    slides: deck.slides.map((slide) => ({ ...slide, elements: each(slide.elements) })),
  });
}
