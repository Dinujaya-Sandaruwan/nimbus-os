import type { Arrival, LeftView, ScrollAnchor } from '../shared/scrollAnchor';

/**
 * Where each open note was left, so coming back to it, in a tab or after a switch
 * between reading and editing, lands in the same place. It's only ever a nicety: it
 * doesn't outlast the page, and the oldest places get dropped.
 */
const KEPT = 200;

export type ViewMode = 'read' | 'edit';

interface Place {
  anchor: ScrollAnchor;
  textLength: number;
  /** Each view's own pixel, good until the reader moves in the other one. */
  exact: Partial<Record<ViewMode, { scrollTop: number; width: number }>>;
}

const places = new Map<string, Place>();

/** Notes where a view was left. Without having moved, its anchor stands, so a round trip is exact. */
export function leaveView(
  key: string,
  mode: ViewMode,
  textLength: number,
  { anchor, scrollTop, width }: LeftView,
  moved: boolean,
): void {
  const was = places.get(key);
  const own = { scrollTop, width };
  const stands = was && !moved && was.textLength === textLength;
  places.delete(key);
  places.set(
    key,
    stands
      ? { ...was, exact: { ...was.exact, [mode]: own } }
      : { anchor, textLength, exact: { [mode]: own } },
  );
  if (places.size > KEPT) {
    for (const oldest of places.keys()) {
      places.delete(oldest);
      break;
    }
  }
}

export function arriveAt(
  key: string,
  mode: ViewMode,
  textLength: number,
  width: number,
): Arrival | null {
  const place = places.get(key);
  if (!place) return null;
  const own = place.exact[mode];
  const stands = own?.width === width && place.textLength === textLength;
  return { anchor: place.anchor, exact: stands ? own.scrollTop : null };
}

/** For tests. */
export function forgetPlaces() {
  places.clear();
}
