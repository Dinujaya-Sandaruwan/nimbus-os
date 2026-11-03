import { ChevronRight } from 'lucide-react';

import { usePreviewHover } from '../../shared/preview';
import { folderOf, noteTitle } from '../../shared/resolve';
import type { VaultNavigator } from '../../shared/types';

import type { SearchHit, Snippet } from './engine';
import styles from './SearchPanel.module.css';

export function Marked({ text, ranges }: Pick<Snippet, 'text' | 'ranges'>) {
  const parts = [];
  let at = 0;
  for (const [from, to] of ranges) {
    if (from < at) continue;
    parts.push(text.slice(at, from));
    parts.push(<mark key={from}>{text.slice(from, to)}</mark>);
    at = to;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

const firstMatch = ({ text, ranges: [first] }: Snippet) =>
  first ? text.slice(first[0], first[1]) : undefined;

interface ResultGroupProps {
  hit: SearchHit;
  /** Where the words are in the note's name. */
  titleRanges: [number, number][];
  folded: boolean;
  onFold: () => void;
  nav: VaultNavigator;
}

/** One note's matches, under a heading that previews the note and can fold them away. */
export function ResultGroup({ hit, titleRanges, folded, onFold, nav }: ResultGroupProps) {
  const hover = usePreviewHover(hit.rel, { side: 'beside' });
  const title = noteTitle(hit.rel);
  const folder = folderOf(hit.rel);
  const foldable = hit.snippets.length > 0;
  return (
    <li>
      <div className={styles.head}>
        {foldable ? (
          <button
            type="button"
            className={styles.twist}
            aria-label={`${folded ? 'Show' : 'Hide'} matches in ${title}`}
            aria-expanded={!folded}
            onClick={onFold}
          >
            <ChevronRight size={12} className={folded ? styles.twistIcon : styles.twistOpen} />
          </button>
        ) : (
          <span className={styles.twist} />
        )}
        <button
          type="button"
          className={styles.note}
          {...hover}
          onClick={(event) => void nav.open(hit.rel, { newTab: event.metaKey || event.ctrlKey })}
        >
          <span className={styles.noteName}>
            <Marked text={title} ranges={titleRanges} />
          </span>
          {folder && <span className={styles.folder}>{folder}</span>}
          {hit.count > 0 && <span className={styles.count}>{hit.count}</span>}
        </button>
      </div>
      {!folded &&
        hit.snippets.map((snippet) => (
          <button
            type="button"
            key={snippet.line}
            className={styles.snippet}
            onClick={(event) =>
              void nav.open(hit.rel, {
                line: snippet.line,
                find: firstMatch(snippet),
                newTab: event.metaKey || event.ctrlKey,
              })
            }
          >
            <Marked text={snippet.text} ranges={snippet.ranges} />
          </button>
        ))}
    </li>
  );
}
