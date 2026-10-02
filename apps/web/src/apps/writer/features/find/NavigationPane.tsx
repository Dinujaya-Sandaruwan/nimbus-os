import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { TaskPane } from '@/components/office/TaskPane';

import { useWriter, useWriterStore } from '../../shared/editor/store';

import { findAgain, goToMatch } from './commands';
import { HeadingsList } from './HeadingsList';
import { currentMatch, searchOf, setSearch } from './highlight';
import styles from './NavigationPane.module.css';
import { resultContext } from './results';

/** What the pane says of the search: which result is selected, how many, or none. */
function status(query: string, count: number, current: number): string {
  if (!query) return '';
  if (!count) return 'No matches';
  if (current >= 0) return `Result ${current + 1} of ${count}`;
  return count === 1 ? '1 result' : `${count} results`;
}

const TABS = [
  { id: 'headings', label: 'Headings' },
  { id: 'results', label: 'Results' },
] as const;

type PaneTab = (typeof TABS)[number]['id'];

/**
 * Word's Navigation pane: a box that searches the document as it's typed
 * in, every match highlighted, with the document's headings on one tab
 * and the matches amid their text on the other.
 */
export function NavigationPane({ onClose }: { onClose: () => void }) {
  const store = useWriterStore();
  const editor = useWriter((state) => state.editor);
  const run = useWriter((state) => state.run);
  const shown = useWriter((state) => state.paneShown);
  const input = useRef<HTMLInputElement>(null);
  const { query, matches } = searchOf(editor);
  const current = currentMatch(editor);
  const [tab, setTab] = useState<PaneTab>('results');
  // Ctrl+F turns the pane to its results, as Word's does.
  const [shownAt, setShownAt] = useState(shown);
  if (shownAt !== shown) {
    setShownAt(shown);
    setTab('results');
  }

  useEffect(() => {
    input.current?.select();
  }, [shown]);

  // Closing the pane takes its highlights away, as Word's does.
  useEffect(
    () => () => {
      store.getState().run(setSearch({ query: '', highlight: false }), false);
    },
    [store],
  );

  const search = (text: string) => run(setSearch({ query: text, highlight: true }), false);

  return (
    <TaskPane title="Navigation" onClose={onClose}>
      <div className={styles.search}>
        <input
          ref={input}
          className={styles.box}
          placeholder="Search document"
          aria-label="Search document"
          spellCheck={false}
          value={query}
          onChange={(event) => search(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            run(findAgain(event.shiftKey), false);
          }}
        />
        {query ? (
          <button
            type="button"
            className={styles.clear}
            aria-label="Clear search"
            onClick={() => {
              search('');
              input.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        ) : (
          <Search className={styles.glass} size={14} aria-hidden />
        )}
      </div>
      <div className={styles.tabs} role="tablist" aria-label="Navigation">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={styles.status}>
        <span aria-live="polite">{status(query, matches.length, current)}</span>
        <span className={styles.steps}>
          <button
            type="button"
            className={styles.step}
            aria-label="Previous result"
            title="Previous result"
            disabled={!matches.length}
            onClick={() => run(findAgain(true), false)}
          >
            <ChevronUp size={14} />
          </button>
          <button
            type="button"
            className={styles.step}
            aria-label="Next result"
            title="Next result"
            disabled={!matches.length}
            onClick={() => run(findAgain(), false)}
          >
            <ChevronDown size={14} />
          </button>
        </span>
      </div>
      {tab === 'headings' ? (
        <HeadingsList />
      ) : query ? (
        <ul className={styles.results} aria-label="Results">
          {matches.map((match, index) => {
            const { before, text, after } = resultContext(editor.doc, match);
            return (
              <li key={`${match.from}-${match.to}`}>
                <button
                  type="button"
                  className={styles.result}
                  aria-current={index === current || undefined}
                  onClick={() => run(goToMatch(match), false)}
                >
                  {before}
                  <strong>{text}</strong>
                  {after}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.hint}>Search for text in your document.</p>
      )}
    </TaskPane>
  );
}
