/** Dragging slides to a new place, among thumbnails in a list or a grid. */
import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

import { moveSlides, type Store } from '../../shared/store/ops';

const THRESHOLD = 5;

export function useSlideDrag(
  store: Store,
  container: RefObject<HTMLElement | null>,
  axis: 'list' | 'grid',
) {
  const [dropAt, setDropAt] = useState<number | null>(null);
  const dropRef = useRef<number | null>(null);

  const place = (event: PointerEvent): number | null => {
    const items = container.current?.querySelectorAll<HTMLElement>('[data-slide-index]');
    if (!items?.length) return null;
    let at = items.length;
    for (const [index, item] of [...items].entries()) {
      const rect = item.getBoundingClientRect();
      if (axis === 'list') {
        if (event.clientY < rect.top + rect.height / 2) {
          at = index;
          break;
        }
      } else if (event.clientY < rect.bottom && event.clientX < rect.left + rect.width / 2) {
        at = index;
        break;
      }
    }
    return at;
  };

  const begin = (down: ReactPointerEvent, onClickWithoutDrag: () => void) => {
    const startX = down.clientX;
    const startY = down.clientY;
    let dragging = false;
    const move = (event: PointerEvent) => {
      if (!dragging && Math.hypot(event.clientX - startX, event.clientY - startY) < THRESHOLD)
        return;
      dragging = true;
      const at = place(event);
      dropRef.current = at;
      setDropAt(at);
      // Keep the list scrolling while dragging past its ends.
      const box = container.current?.getBoundingClientRect();
      if (box && container.current) {
        if (event.clientY < box.top + 24) container.current.scrollTop -= 12;
        else if (event.clientY > box.bottom - 24) container.current.scrollTop += 12;
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const at = dropRef.current;
      dropRef.current = null;
      setDropAt(null);
      if (dragging && at !== null) moveSlides(store, at);
      if (!dragging) onClickWithoutDrag();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  return { dropAt, begin };
}
