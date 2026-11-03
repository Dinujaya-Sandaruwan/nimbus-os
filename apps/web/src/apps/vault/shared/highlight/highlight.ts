import type { Segment } from './engine';
import { normalizeLanguage } from './languages';

export type { Segment };

/** Past this, parsing and thousands of spans cost more than colours are worth. */
export const MAX_HIGHLIGHT_CHARS = 200_000;

const CACHE_ENTRIES = 300;
const cache = new Map<string, Segment[]>();

const keyOf = (code: string, language: string) => `${language}\0${code}`;

/** Whether a block could be coloured at all, without loading anything. */
export function canHighlight(code: string, info: string): boolean {
  return normalizeLanguage(info) !== null && code.length > 0 && code.length <= MAX_HIGHLIGHT_CHARS;
}

/** Colours already worked out, so coming back to a note paints them straight away. */
export function cachedHighlight(code: string, info: string): Segment[] | null {
  const language = normalizeLanguage(info);
  if (!language) return null;
  const key = keyOf(code, language);
  const found = cache.get(key);
  if (!found) return null;
  cache.delete(key);
  cache.set(key, found);
  return found;
}

function remember(key: string, segments: Segment[]) {
  cache.set(key, segments);
  if (cache.size <= CACHE_ENTRIES) return;
  const oldest = cache.keys().next().value;
  if (oldest !== undefined) cache.delete(oldest);
}

/** One block at a time, so a note full of code never queues up a burst of work. */
let queue: Promise<unknown> = Promise.resolve();

function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    // Safari has no requestIdleCallback.
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => resolve(), { timeout: 400 });
    } else setTimeout(resolve, 30);
  });
}

/**
 * The block as coloured runs, or null if it stays plain. Parsers load on first
 * use and the work waits for an idle moment, so it never holds up first paint.
 */
export function highlightCode(
  code: string,
  info: string,
  signal?: AbortSignal,
): Promise<Segment[] | null> {
  const language = normalizeLanguage(info);
  if (!language || !canHighlight(code, info)) return Promise.resolve(null);
  const cached = cachedHighlight(code, info);
  if (cached) return Promise.resolve(cached);

  const run = async () => {
    if (signal?.aborted) return null;
    await whenIdle();
    if (signal?.aborted) return null;
    const { highlightSegments } = await import('./engine');
    const segments = await highlightSegments(code, info, signal);
    if (segments) remember(keyOf(code, language), segments);
    return segments;
  };
  const result = queue.then(run, run);
  queue = result.catch(() => null);
  return result;
}
