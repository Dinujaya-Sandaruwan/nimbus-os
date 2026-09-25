/**
 * Play order for a queue of tracks: in sequence or shuffled, and where to
 * go next under each repeat mode.
 */

export type Repeat = 'off' | 'all' | 'one';

/**
 * The order to play `length` tracks in, beginning with `start`. Shuffled
 * orders still begin with `start`, so turning shuffle on does not skip
 * the song that is playing.
 */
export function playOrder(
  length: number,
  start: number,
  shuffle: boolean,
  random: () => number = Math.random,
): number[] {
  const order = Array.from({ length }, (_, i) => i);
  if (!shuffle || length < 2) return order;
  const rest = order.filter((i) => i !== start);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const swap = rest[i] ?? 0;
    rest[i] = rest[j] ?? 0;
    rest[j] = swap;
  }
  return [start, ...rest];
}

/**
 * The position after `position`, or null when playback should stop.
 * `ended` is true when the track finished by itself; skipping by hand
 * moves on even when repeating one song.
 */
export function nextPosition(
  position: number,
  length: number,
  repeat: Repeat,
  ended: boolean,
): number | null {
  if (!length) return null;
  if (ended && repeat === 'one') return position;
  if (position + 1 < length) return position + 1;
  return repeat === 'off' ? null : 0;
}

/**
 * Where "previous" goes: back to the start of the song if it has been
 * playing a while, otherwise to the song before (wrapping when repeating).
 */
export function previousPosition(
  position: number,
  length: number,
  repeat: Repeat,
  elapsed: number,
): number | 'restart' {
  if (elapsed > 3 || !length) return 'restart';
  if (position > 0) return position - 1;
  return repeat === 'all' ? length - 1 : 'restart';
}
