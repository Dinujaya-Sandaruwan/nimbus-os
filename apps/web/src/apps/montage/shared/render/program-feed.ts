/**
 * The Program monitor's picture, shrunk, for panels that analyse it
 * (Lumetri Scopes). The monitor only reads frames back while someone is
 * listening, so the feed costs nothing when no scope is open.
 */
import type { MontageStore } from '../store/store';

/** One shown frame's pixels, top row first, premultiplied over black. */
export interface FrameSample {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

type Listener = (sample: FrameSample | null) => void;

/** How wide a sample is: plenty for a scope, cheap to read back each frame. */
export const SAMPLE_WIDTH = 320;

export class ProgramFeed {
  private readonly listeners = new Set<Listener>();
  private last: FrameSample | null = null;
  /** Set by the Program monitor: draws its frame again, so a new listener gets a current one. */
  onRequest: (() => void) | null = null;

  /** Whether anyone is listening, so frames are worth reading back. */
  get wanted(): boolean {
    return this.listeners.size > 0;
  }

  /** Calls `listener` with the latest sample now and each one after; returns the unsubscribe. */
  subscribe(listener: Listener): () => void {
    // Frames shown while nobody listened weren't read back, so the last sample may be stale.
    const first = !this.wanted;
    if (first) this.last = null;
    this.listeners.add(listener);
    listener(this.last);
    if (first) this.onRequest?.();
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** A new frame was shown, or null when the monitor went blank. */
  publish(sample: FrameSample | null): void {
    this.last = sample;
    for (const listener of this.listeners) listener(sample);
  }
}

const feeds = new WeakMap<MontageStore, ProgramFeed>();

/** The window's feed, made on first use. */
export function programFeed(store: MontageStore): ProgramFeed {
  let feed = feeds.get(store);
  if (!feed) {
    feed = new ProgramFeed();
    feeds.set(store, feed);
  }
  return feed;
}
