import { useCallback, useEffect, useState } from 'react';

import { cachedFeed, FRESH_MS, feedInMemory, loadFeed } from '../library/feeds';
import type { Feed } from '../feeds/types';

export interface FeedState {
  feed: Feed | null;
  /** A fresh copy is being read. */
  loading: boolean;
  error: string | null;
  reload: () => void;
}

interface Loaded {
  url: string | null;
  feed: Feed | null;
  error: string | null;
  loading: boolean;
}

const start = (url: string | null): Loaded => ({
  url,
  feed: url ? (feedInMemory(url)?.feed ?? null) : null,
  error: null,
  loading: false,
});

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * A show's feed: the saved copy straight away, then a fresh one when the
 * saved copy is old (or on `reload`).
 */
export function useFeed(url: string | null): FeedState {
  const [state, setState] = useState(() => start(url));
  const [attempt, setAttempt] = useState(0);

  // A different show starts from its own saved copy.
  if (state.url !== url) setState(start(url));

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const live = () => !controller.signal.aborted;
    const update = (change: Partial<Loaded>) =>
      setState((s) => (s.url === url ? { ...s, ...change } : s));
    void (async () => {
      const cached = await cachedFeed(url);
      if (!live()) return;
      if (cached) update({ feed: cached.feed });
      if (cached && attempt === 0 && Date.now() - cached.fetched < FRESH_MS) return;
      update({ loading: true });
      try {
        const feed = await loadFeed(url, { force: true, signal: controller.signal });
        if (live()) update({ feed, error: null, loading: false });
      } catch (error) {
        if (live()) update({ error: message(error), loading: false });
      }
    })();
    return () => {
      controller.abort();
      update({ loading: false });
    };
  }, [url, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const current = state.url === url;
  return {
    feed: current ? state.feed : null,
    loading: current && state.loading,
    error: current ? state.error : null,
    reload,
  };
}

/** The result of an async lookup, run again whenever `key` changes (and given it). */
export function useAsync<T>(
  key: string | null,
  load: (signal: AbortSignal, key: string) => Promise<T>,
): { value: T | undefined; error: string | null; loading: boolean } {
  const [state, setState] = useState<{ key: string | null; value?: T; error: string | null }>({
    key: null,
    error: null,
  });

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    load(controller.signal, key).then(
      (value) => {
        if (!controller.signal.aborted) setState({ key, value, error: null });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ key, error: message(error) });
      },
    );
    return () => controller.abort();
    // `load` is expected to change whenever `key` does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = state.key === key;
  return {
    value: current ? state.value : undefined,
    error: current ? state.error : null,
    loading: key !== null && !current,
  };
}
