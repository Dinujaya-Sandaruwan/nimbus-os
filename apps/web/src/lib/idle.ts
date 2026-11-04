const FALLBACK_DELAY_MS = 1000;

/**
 * Runs `work` when the browser has a moment, and returns how to call it off.
 * Safari has no requestIdleCallback, so there it waits a moment instead.
 */
export function whenIdle(work: () => void, timeout: number): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const idle = window.requestIdleCallback(() => work(), { timeout });
    return () => window.cancelIdleCallback(idle);
  }
  const timer = window.setTimeout(work, Math.min(timeout, FALLBACK_DELAY_MS));
  return () => window.clearTimeout(timer);
}
