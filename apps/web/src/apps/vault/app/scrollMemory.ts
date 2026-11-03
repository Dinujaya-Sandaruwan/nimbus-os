/**
 * How far down each open note is, so coming back to it, in a tab or after a
 * switch between reading and editing, lands in the same place. It's only ever
 * a nicety: it doesn't outlast the page, and the oldest places get dropped.
 */
const KEPT = 200;
const places = new Map<string, number>();

export function rememberScroll(key: string, ratio: number): void {
  places.delete(key);
  places.set(key, ratio);
  if (places.size > KEPT) {
    for (const oldest of places.keys()) {
      places.delete(oldest);
      break;
    }
  }
}

export const recallScroll = (key: string): number => places.get(key) ?? 0;
