import { ArrowDownUp, ChevronsDownUp, ChevronsUpDown, Search, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import { noteTitle } from '../../shared/resolve';
import type { IndexSnapshot, VaultNavigator } from '../../shared/types';
import { Spinner } from '../../shared/ui';
import { takeFocus } from '../../shared/ui/focus';

import {
  isEmptyQuery,
  parseQuery,
  rangesIn,
  runSearch,
  wantedTerms,
  type SearchHit,
} from './engine';
import { ResultGroup } from './ResultGroup';
import styles from './SearchPanel.module.css';
import { sortedHits, type SearchSort } from './sort';

const DEBOUNCE_MS = 200;
/** How often to look again while the index is still reading new notes. */
const REFRESH_MS = 800;
const SHOWN_NOTES = 200;
/** The field's border isn't part of its scroll height. */
const BORDERS = 1;

const SORTS: { sort: SearchSort; label: string }[] = [
  { sort: 'name-asc', label: 'File Name (A to Z)' },
  { sort: 'name-desc', label: 'File Name (Z to A)' },
  { sort: 'modified-desc', label: 'Modified Time (New to Old)' },
  { sort: 'modified-asc', label: 'Modified Time (Old to New)' },
];

interface SearchPanelProps {
  snapshot: IndexSnapshot;
  index: Pick<VaultIndex, 'textOf'>;
  nav: VaultNavigator;
  query: string;
  onQueryChange: (query: string) => void;
  /** Above zero when something wants the search box focused. */
  focusSignal: number;
  /** Says the wish has been met, so that showing the panel again later doesn't repeat it. */
  onFocusTaken: () => void;
  sort: SearchSort;
  onSort: (sort: SearchSort) => void;
}

interface Results {
  query: string;
  hits: readonly SearchHit[];
  searched: number;
  done: boolean;
}

/** Search across the vault, which says plainly how much of it has been read so far. */
export function SearchPanel({
  snapshot,
  index,
  nav,
  query,
  onQueryChange,
  focusSignal,
  onFocusTaken,
  sort,
  onSort,
}: SearchPanelProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [debounced, setDebounced] = useState(query);
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  // Folding is about the results in front of you, so each new search starts unfolded.
  const [foldedFor, setFoldedFor] = useState(query);
  if (foldedFor !== query) {
    setFoldedFor(query);
    if (folded.size) setFolded(new Set());
  }

  // A narrow panel wraps a long query rather than hiding its start, so the field grows to fit.
  useLayoutEffect(() => {
    const element = input.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight + BORDERS}px`;
  }, [query]);

  useEffect(() => {
    if (!focusSignal || !input.current) return;
    takeFocus(input.current, { select: true });
    onFocusTaken();
  }, [focusSignal, onFocusTaken]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), query ? DEBOUNCE_MS : 0);
    return () => clearTimeout(timer);
  }, [query]);

  const parsed = useMemo(() => parseQuery(debounced), [debounced]);
  const empty = isEmptyQuery(parsed);

  const reading = snapshot.status === 'crawling';
  // While the index reads on, repeat at a steady pace rather than with every note.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!reading || empty) return;
    const timer = setInterval(() => setTick((value) => value + 1), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reading, empty]);

  const pace = reading ? tick : snapshot.notesVersion;

  const { files, facts } = snapshot;
  const notes = useMemo(
    () => [...files.values()].filter((file) => file.isNote).map((file) => file.rel),
    [files],
  );

  useEffect(() => {
    if (empty) return;
    let cancelled = false;
    void runSearch({
      query: parsed,
      notes,
      textOf: (rel) => index.textOf(rel),
      factsOf: (rel) => facts.get(rel),
      onHits: (hits, searched) => {
        setResults({ query: debounced, hits, searched, done: searched === notes.length });
      },
      isCancelled: () => cancelled,
    });
    return () => {
      cancelled = true;
    };
    // While the index reads on, the tick paces repeats; after that, real changes do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, notes, index, pace, snapshot.status, empty, debounced]);

  // What's been typed, which is ahead of what's been searched for by a moment.
  const typed = !isEmptyQuery(parseQuery(query));
  const shown = !empty && results?.query === debounced ? results : null;
  const searching = typed && (!shown?.done || query !== debounced);
  const { read, total, failed } = snapshot.progress;
  const hits = useMemo(
    () => sortedHits(shown?.hits ?? [], sort, files),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- files is mutated in place
    [shown?.hits, sort, files, snapshot.filesVersion],
  );
  const wanted = wantedTerms(parsed);
  const foldable = hits.filter((hit) => hit.snippets.length > 0);
  const anyOpen = foldable.some((hit) => !folded.has(hit.rel));
  const allLabel = anyOpen ? 'Collapse results' : 'Expand results';

  return (
    <div className={styles.panel}>
      <div className={styles.field}>
        <Search size={13} className={styles.fieldIcon} />
        <textarea
          ref={input}
          className={styles.input}
          role="searchbox"
          rows={1}
          spellCheck={false}
          placeholder="Search notes"
          aria-label="Search notes"
          value={query}
          onChange={(event) => onQueryChange(event.target.value.replace(/\r?\n/g, ' '))}
          onKeyDown={(event) => {
            // As a one-line search box behaves.
            if (event.key === 'Enter') event.preventDefault();
            if (event.key === 'Escape' && query) onQueryChange('');
          }}
        />
        {searching ? (
          <span className={styles.fieldEnd}>
            <Spinner size={12} />
          </span>
        ) : (
          query && (
            <button
              type="button"
              className={styles.clear}
              aria-label="Clear search"
              onClick={() => onQueryChange('')}
            >
              <X size={12} />
            </button>
          )
        )}
      </div>

      {!typed ? (
        <p className={styles.help}>
          Words must all appear. Use “quotes” for a phrase, -word to leave one out, and{' '}
          <code>tag:</code>, <code>path:</code> or <code>file:</code> to narrow it down.
        </p>
      ) : (
        <>
          <div className={styles.summary}>
            <div className={styles.tally} role="status">
              {shown ? (
                <span>
                  {!hits.length && !searching && !reading
                    ? 'No notes match'
                    : hits.length === 1
                      ? '1 note'
                      : `${hits.length} notes`}
                  {searching && !reading ? ' so far' : ''}
                </span>
              ) : (
                <span>Searching…</span>
              )}
              {reading && (
                <span className={styles.partial}>
                  Read {read} of {total} so far
                </span>
              )}
            </div>
            <span className={styles.tools}>
              <button
                type="button"
                className={styles.tool}
                aria-label="Sort order"
                title="Sort order"
                onClick={(event) => {
                  const entries: MenuEntry[] = SORTS.map((option) => ({
                    label: option.label,
                    checked: option.sort === sort,
                    onSelect: () => onSort(option.sort),
                  }));
                  entries.splice(2, 0, { type: 'separator' });
                  openContextMenu(event, entries);
                }}
              >
                <ArrowDownUp size={13} />
              </button>
              <button
                type="button"
                className={styles.tool}
                aria-label={allLabel}
                title={allLabel}
                disabled={!foldable.length}
                onClick={() => setFolded(new Set(anyOpen ? foldable.map((hit) => hit.rel) : []))}
              >
                {anyOpen ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
              </button>
            </span>
          </div>
          {failed > 0 && !reading && (
            <p className={styles.notice}>
              {failed === 1
                ? '1 note couldn’t be read, so wasn’t searched.'
                : `${failed} notes couldn’t be read, so weren’t searched.`}
            </p>
          )}
          <ul className={styles.results}>
            {hits.slice(0, SHOWN_NOTES).map((hit) => (
              <ResultGroup
                key={hit.rel}
                hit={hit}
                titleRanges={rangesIn(noteTitle(hit.rel), wanted)}
                folded={folded.has(hit.rel)}
                onFold={() => {
                  const next = new Set(folded);
                  if (!next.delete(hit.rel)) next.add(hit.rel);
                  setFolded(next);
                }}
                nav={nav}
              />
            ))}
            {hits.length > SHOWN_NOTES && (
              <li className={styles.notice}>
                Showing the first {SHOWN_NOTES}. Add a word to narrow it down.
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  );
}
