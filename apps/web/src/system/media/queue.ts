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
  return [
    start,
    ...scrambled(
      order.filter((i) => i !== start),
      random,
    ),
  ];
}

function scrambled(items: number[], random: () => number): number[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const swap = list[i] ?? 0;
    list[i] = list[j] ?? 0;
    list[j] = swap;
  }
  return list;
}

/**
 * Another shuffled pass over the tracks in `order`, for when a shuffled queue
 * repeats. It never opens with the song that just finished, and leaves what
 * came before in place so "previous" can walk back through it.
 */
export function nextPass(order: number[], random: () => number = Math.random): number[] {
  const unique = [...new Set(order)];
  const last = order.at(-1);
  if (unique.length < 2 || last === undefined) return unique;
  const pass = scrambled(unique, random);
  if (pass[0] !== last) return pass;
  const swapWith = 1 + Math.floor(random() * (pass.length - 1));
  pass[0] = pass[swapWith] ?? last;
  pass[swapWith] = last;
  return pass;
}

/**
 * The order after turning shuffle on or off mid-queue. The song playing stays
 * current and only tracks already in the order remain, so anything the
 * listener removed stays removed.
 */
export function reorderForShuffle(
  order: number[],
  position: number,
  shuffle: boolean,
  random: () => number = Math.random,
): { order: number[]; position: number } {
  const unique = [...new Set(order)];
  const current = order[position];
  if (current === undefined) return { order: unique, position: 0 };
  if (!shuffle) {
    const sorted = unique.sort((a, b) => a - b);
    return { order: sorted, position: sorted.indexOf(current) };
  }
  return {
    order: [
      current,
      ...scrambled(
        unique.filter((i) => i !== current),
        random,
      ),
    ],
    position: 0,
  };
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
