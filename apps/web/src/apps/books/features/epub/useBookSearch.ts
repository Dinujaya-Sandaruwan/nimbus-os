import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { EpubBook } from '../../shared/epub/book';
import type { SearchRow } from '../../shared/reader/panels';

import { searchBook, type SearchHit } from './search';

const DEBOUNCE = 240;

/** The label for a chapter: the last contents entry at or before it. */
export function chapterLabel(book: EpubBook, spine: number): string {
  let label = '';
  for (const entry of book.flatToc) {
    if (entry.spine <= spine) label = entry.label;
  }
  return label;
}

export function useBookSearch(book: EpubBook) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const text = query.trim();
    const timer = setTimeout(() => {
      setHits([]);
      setActive(null);
      setProgress(0);
      if (!text) {
        setSearching(false);
        return;
      }
      setSearching(true);
      void searchBook(book, text, controller.signal, (found, done, total) => {
        if (controller.signal.aborted) return;
        if (found.length > 0) setHits((all) => [...all, ...found]);
        setProgress(done / total);
      }).finally(() => {
        if (!controller.signal.aborted) setSearching(false);
      });
    }, DEBOUNCE);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [book, query]);

  const rows: SearchRow[] = useMemo(
    () =>
      hits.map((hit) => ({
        id: hit.id,
        group: chapterLabel(book, hit.spine) || 'Start',
        before: hit.before,
        match: hit.match,
        after: hit.after,
      })),
    [book, hits],
  );

  const byId = useMemo(() => new Map(hits.map((hit) => [hit.id, hit])), [hits]);
  const find = useCallback((id: string) => byId.get(id) ?? null, [byId]);

  return { query, setQuery, hits, rows, searching, progress, active, setActive, find };
}
