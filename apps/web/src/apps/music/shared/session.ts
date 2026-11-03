/** Turning a saved queue back into songs. Songs no longer around are dropped. */
import type { RestoredQueue, Track } from '@/stores/player';

import type { SavedQueue } from './store';

/** How long a saved queue may get; shuffle passes pile up in `order`. */
const MAX_SAVED_ORDER = 2000;

export function savedQueueOf(state: {
  queue: Track[];
  order: number[];
  position: number;
  time: number;
}): SavedQueue | null {
  if (!state.queue[state.order[state.position] ?? -1]) return null;
  // Keep what's ahead; history is dropped first when a queue grows very long.
  const from = Math.max(0, state.order.length - MAX_SAVED_ORDER);
  const start = Math.min(from, state.position);
  return {
    paths: state.queue.map((t) => t.path),
    order: state.order.slice(start),
    position: state.position - start,
    time: state.time,
  };
}

export function resolveSavedQueue(
  saved: SavedQueue,
  find: (path: string) => Track | undefined,
): RestoredQueue | null {
  const tracks: Track[] = [];
  const moved = new Map<number, number>();
  saved.paths.forEach((path, index) => {
    const track = find(path);
    if (!track) return;
    moved.set(index, tracks.length);
    tracks.push(track);
  });
  const order: number[] = [];
  let position = 0;
  let currentKept = false;
  for (const [at, index] of saved.order.entries()) {
    const target = moved.get(index);
    if (at === saved.position) {
      position = order.length;
      currentKept = target !== undefined;
    }
    if (target !== undefined) order.push(target);
  }
  if (!order.length) return null;
  return {
    tracks,
    order,
    position: Math.min(position, order.length - 1),
    time: currentKept ? Math.max(0, saved.time) : 0,
  };
}
