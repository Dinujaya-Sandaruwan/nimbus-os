/** How close to the edge of the row a tab may stop, so the fade there doesn't cover it. */
export const EDGE_ROOM = 24;

export interface RowEdges {
  /** There's more of the row off to the left. */
  before: boolean;
  /** There's more of the row off to the right. */
  after: boolean;
}

export const NO_EDGES: RowEdges = { before: false, after: false };

/** Browsers can stop a pixel short of the end when zoomed, so that's still the end. */
export function edgesOf(scrollLeft: number, scrollWidth: number, clientWidth: number): RowEdges {
  return { before: scrollLeft > 1, after: scrollLeft + clientWidth < scrollWidth - 1 };
}

/** Where to scroll the row to so a tab is in view, moving no further than that takes. */
export function scrollToShow(
  tab: { left: number; width: number },
  row: { scrollLeft: number; scrollWidth: number; clientWidth: number },
): number {
  if (tab.width >= row.clientWidth) return tab.left;
  const room = Math.min(EDGE_ROOM, Math.max(0, (row.clientWidth - tab.width) / 2));
  const fromLeft = tab.left - room;
  const fromRight = tab.left + tab.width + room - row.clientWidth;
  if (fromLeft < row.scrollLeft) return Math.max(0, fromLeft);
  if (fromRight > row.scrollLeft) return Math.min(fromRight, row.scrollWidth - row.clientWidth);
  return row.scrollLeft;
}
