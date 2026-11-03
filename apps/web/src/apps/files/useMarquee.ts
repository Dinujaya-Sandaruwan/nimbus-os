import { useState, type RefObject } from 'react';

import type { Selection } from './useSelection';

export interface MarqueeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Dragging on the empty background of a folder selects what the rectangle touches. */
export function useMarquee(container: RefObject<HTMLDivElement | null>, selection: Selection) {
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);

  const onBackgroundPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (
      event.button !== 0 ||
      (event.target !== event.currentTarget.firstElementChild &&
        event.target !== event.currentTarget)
    )
      return;
    const content = container.current;
    if (!content) return;
    content.focus({ preventScroll: true });
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    const initial = additive ? new Set(selection.selected) : new Set<string>();
    if (!additive) selection.clear();
    const origin = content.getBoundingClientRect();
    const start = {
      x: event.clientX - origin.left + content.scrollLeft,
      y: event.clientY - origin.top + content.scrollTop,
    };
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);

    const onMove = (e: PointerEvent) => {
      const x = e.clientX - origin.left + content.scrollLeft;
      const y = e.clientY - origin.top + content.scrollTop;
      const rect = {
        x: Math.min(start.x, x),
        y: Math.min(start.y, y),
        width: Math.abs(x - start.x),
        height: Math.abs(y - start.y),
      };
      setMarquee(rect);
      const hits = new Set(initial);
      content.querySelectorAll<HTMLElement>('[data-path]').forEach((item) => {
        const r = item.getBoundingClientRect();
        const ix = r.left - origin.left + content.scrollLeft;
        const iy = r.top - origin.top + content.scrollTop;
        if (
          ix < rect.x + rect.width &&
          ix + r.width > rect.x &&
          iy < rect.y + rect.height &&
          iy + r.height > rect.y
        ) {
          const itemPath = item.dataset.path;
          if (itemPath) hits.add(itemPath);
        }
      });
      selection.set(hits);
    };
    const onUp = () => {
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      setMarquee(null);
    };
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
  };

  return { marquee, onBackgroundPointerDown };
}
