import { useEffect, type RefObject } from 'react';

import type { Store } from '../../shared/store/ops';

const MARGIN = 24;

/** Keeps the scale that fits the slide into the viewport up to date. */
export function useFit(viewport: RefObject<HTMLElement | null>, store: Store, reserve = 0): void {
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const update = () => {
      const { size } = store.getState().deck;
      const scale = Math.min(
        (element.clientWidth - MARGIN * 2) / size.w,
        (element.clientHeight - reserve - MARGIN * 2) / size.h,
      );
      const next = Math.max(0.05, scale);
      if (Math.abs(next - store.getState().fitScale) > 0.001) store.getState().setFitScale(next);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.deck.size !== previous.deck.size) update();
    });
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [viewport, store, reserve]);
}
