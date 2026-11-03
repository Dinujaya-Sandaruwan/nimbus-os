import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { SearchRow } from '../../shared/reader/panels';

import type { PageTexts } from './pageText';
import type { Rect } from './rects';
import { findInPage } from './textMatch';

const DEBOUNCE = 220;
const MAX_HITS = 1000;

export interface PdfHit {
  id: string;
  page: number;
  rects: Rect[];
  before: string;
  match: string;
  after: string;
}

/** Search through a PDF a page at a time, so results arrive as they're found. */
export function usePdfSearch(texts: PageTexts, pageCount: number) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<PdfHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const { signal } = controller;
    const text = query.trim();
    const run = async () => {
      let found = 0;
      for (let page = 1; page <= pageCount && found < MAX_HITS; page++) {
        const { runs, metrics } = await texts.get(page);
        if (signal.aborted) return;
        const onPage = findInPage(runs, text, metrics)
          .slice(0, MAX_HITS - found)
          .map((hit, index) => ({ ...hit, id: `${String(page)}-${String(index)}`, page }));
        found += onPage.length;
        if (onPage.length > 0) setHits((all) => [...all, ...onPage]);
        setProgress(page / pageCount);
      }
    };
    const timer = setTimeout(() => {
      setHits([]);
      setActive(null);
      setProgress(0);
      setSearching(text.length > 0);
      if (!text) return;
      void run()
        .catch(() => undefined)
        .finally(() => {
          if (!signal.aborted) setSearching(false);
        });
    }, DEBOUNCE);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pageCount, query, texts]);

  const rows = useMemo<SearchRow[]>(
    () =>
      hits.map((hit) => ({
        id: hit.id,
        group: `Page ${String(hit.page)}`,
        before: hit.before,
        match: hit.match,
        after: hit.after,
      })),
    [hits],
  );
  const byId = useMemo(() => new Map(hits.map((hit) => [hit.id, hit])), [hits]);
  const find = useCallback((id: string) => byId.get(id) ?? null, [byId]);

  return { query, setQuery, hits, rows, searching, progress, active, setActive, find };
}
