import { AnimatePresence, motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { usePanels } from '../panels';
import { usePanelDismiss } from '../usePanelDismiss';

import { PROVIDERS } from './providers';
import styles from './Search.module.css';
import { groupResults } from './group';
import type { SearchResult } from './types';

export function SearchPanel() {
  const open = usePanels((s) => s.open === 'search');
  return <AnimatePresence>{open && <SearchBox />}</AnimatePresence>;
}

/** Collects results from every provider, merging asynchronous ones. */
function useSearch(query: string): SearchResult[] {
  const [results, setResults] = useState<SearchResult[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const trimmed = query.trim();
    let collected: SearchResult[] = [];
    const add = (items: SearchResult[]) => {
      if (controller.signal.aborted) return;
      collected = [...collected, ...items];
      setResults(collected);
    };
    if (!trimmed) {
      queueMicrotask(() => add([]));
      return () => controller.abort();
    }
    for (const provider of PROVIDERS) {
      Promise.resolve(provider.search(trimmed, controller.signal)).then(add, () => undefined);
    }
    return () => controller.abort();
  }, [query]);

  return query.trim() ? results : [];
}

function SearchBox() {
  const close = usePanels((s) => s.close);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  usePanelDismiss(ref, true);

  const results = useSearch(query);
  const groups = useMemo(() => groupResults(results), [results]);
  const flat = groups.flatMap((g) => g.items);
  const current = Math.min(selected, Math.max(0, flat.length - 1));

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const run = (result: SearchResult | undefined) => {
    if (!result) return;
    close();
    result.run();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((s) => Math.min(flat.length - 1, s + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((s) => Math.max(0, s - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(flat[current]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (query) setQuery('');
      else close();
    }
  };

  let index = -1;
  return (
    <motion.div
      ref={ref}
      className={styles.panel}
      role="dialog"
      aria-label="Search"
      initial={{ opacity: 0, scale: 0.96, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 500, damping: 36 }}
      onKeyDown={onKeyDown}
    >
      <div className={styles.field}>
        <Search size={22} className={styles.fieldIcon} />
        <input
          ref={inputRef}
          value={query}
          placeholder="Search apps, actions and files"
          aria-label="Search"
          aria-controls="search-results"
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected(0);
          }}
        />
      </div>
      {groups.length > 0 && (
        <div id="search-results" className={styles.results} role="listbox">
          {groups.map((group) => (
            <section key={group.category}>
              <h3 className={styles.category}>{group.category}</h3>
              {group.items.map((result) => {
                index++;
                const position = index;
                return (
                  <div
                    key={`${group.category}:${result.id}`}
                    role="option"
                    aria-selected={position === current}
                    className={styles.row}
                    data-selected={position === current || undefined}
                    onPointerMove={() => setSelected(position)}
                    onClick={() => run(result)}
                  >
                    <span className={styles.icon}>{result.icon}</span>
                    <span className={styles.title}>{result.title}</span>
                    {result.subtitle && <span className={styles.subtitle}>{result.subtitle}</span>}
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      )}
      {query.trim() && groups.length === 0 && <div className={styles.empty}>No Results</div>}
    </motion.div>
  );
}
