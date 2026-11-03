/**
 * Where a view of a note is scrolled to, in terms both views understand: the top, or a
 * line of the source and how far below the top of the view it sits. Their heights
 * differ, so a pixel or a share of the height means something else in the other view.
 */
export type ScrollAnchor = 'top' | { line: number; offset: number };

/** How a view stood when it was left. */
export interface LeftView {
  anchor: ScrollAnchor;
  scrollTop: number;
  width: number;
}

/** Where a view should start: back to its own pixel if nothing has moved, or at the anchor. */
export interface Arrival {
  anchor: ScrollAnchor;
  exact: number | null;
}

/** Scrolling within this long of a view appearing is the view settling, not the reader. */
const SETTLING_MS = 400;

/** Tells a view's own settling apart from scrolling that was asked for. */
export function watchMoves(scroller: HTMLElement) {
  const born = performance.now();
  let touched = false;
  let moved = false;
  const onInput = () => {
    touched = true;
  };
  const onScroll = () => {
    if (touched || performance.now() - born > SETTLING_MS) moved = true;
  };
  const inputs = ['wheel', 'pointerdown', 'touchstart', 'keydown'];
  for (const name of inputs) {
    scroller.addEventListener(name, onInput, { capture: true, passive: true });
  }
  scroller.addEventListener('scroll', onScroll, { passive: true });
  return {
    touched: () => touched,
    moved: () => moved,
    stop() {
      for (const name of inputs) scroller.removeEventListener(name, onInput, { capture: true });
      scroller.removeEventListener('scroll', onScroll);
    },
  };
}
