import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

import { useLatest } from '@/hooks/useLatest';

import { edgesOf, NO_EDGES, scrollToShow, type RowEdges } from './tabRow';

function reveal(row: HTMLElement, active: number | null) {
  if (active === null) return;
  const tab = row.querySelector(`[data-tab="${String(active)}"]`);
  if (!tab) return;
  const box = tab.getBoundingClientRect();
  const left = box.left - row.getBoundingClientRect().left + row.scrollLeft;
  row.scrollLeft = scrollToShow({ left, width: box.width }, row);
}

/**
 * Keeps the tab in front in view, however it came to the front and whatever the row's
 * width comes to, and says which way there are more tabs out of view.
 */
export function useTabRow(
  row: RefObject<HTMLElement | null>,
  active: number | null,
  count: number,
): RowEdges {
  const [edges, setEdges] = useState(NO_EDGES);
  const latestActive = useLatest(active);

  useLayoutEffect(() => {
    if (row.current) reveal(row.current, active);
  }, [row, active, count]);

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const measure = () => {
      const next = edgesOf(element.scrollLeft, element.scrollWidth, element.clientWidth);
      setEdges((now) => (now.before === next.before && now.after === next.after ? now : next));
    };
    const frame = requestAnimationFrame(measure);
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth !== width) reveal(element, latestActive.current);
      width = element.clientWidth;
      measure();
    });
    observer.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, [row, latestActive, count]);

  return edges;
}
