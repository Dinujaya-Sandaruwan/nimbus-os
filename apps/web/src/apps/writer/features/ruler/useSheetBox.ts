import { useLayoutEffect, useState, type RefObject } from 'react';

/** What the rulers measure the pages by, which the page layout hands them. */
export interface RulerFrame {
  /** The desk the pages scroll on. */
  desk: HTMLElement;
  /** Where a page's sheet is on screen, from 0. */
  sheet: (index: number) => DOMRect | null;
}

/** Where a sheet is from a ruler's own corner, in screen pixels. */
export interface SheetBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const same = (a: SheetBox | null, b: SheetBox | null) =>
  a === b ||
  (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/**
 * Keeps the sheet a ruler follows measured from the ruler, as the desk
 * scrolls and resizes and whenever `key` (the zoom, the page) changes.
 */
export function useSheetBox(
  frame: RulerFrame,
  index: number,
  own: RefObject<HTMLElement | null>,
  key: string,
): SheetBox | null {
  const [box, setBox] = useState<SheetBox | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const rect = frame.sheet(index);
      const origin = own.current?.getBoundingClientRect();
      const next =
        rect && origin
          ? {
              x: rect.left - origin.left,
              y: rect.top - origin.top,
              width: rect.width,
              height: rect.height,
            }
          : null;
      setBox((prev) => (same(prev, next) ? prev : next));
    };
    measure();
    let pending = 0;
    const later = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(measure);
    };
    frame.desk.addEventListener('scroll', later, { passive: true });
    const observer = new ResizeObserver(later);
    observer.observe(frame.desk);
    return () => {
      cancelAnimationFrame(pending);
      frame.desk.removeEventListener('scroll', later);
      observer.disconnect();
    };
  }, [frame, index, own, key]);
  return box;
}
