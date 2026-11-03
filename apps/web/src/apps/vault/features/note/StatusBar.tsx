import { useDeferredValue, useMemo } from 'react';

import styles from './Note.module.css';
import { count, noteStats } from './stats';

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'failed';

interface StatusBarProps {
  /** Null until the note's text is here. */
  text: string | null;
  backlinks: number;
  save: SaveState;
  onShowBacklinks: () => void;
  /** Whether the note's shown as plain Markdown. Null when that can't be chosen, as in Read. */
  source?: boolean | null;
  onToggleSource?: () => void;
}

const SAVE_WORDS: Record<SaveState, string> = {
  saved: 'Saved',
  unsaved: 'Unsaved',
  saving: 'Saving',
  failed: 'Not saved',
};

/** A line of quiet facts under the note, the same while reading and editing. */
export function StatusBar({
  text,
  backlinks,
  save,
  onShowBacklinks,
  source = null,
  onToggleSource,
}: StatusBarProps) {
  // Counting a long note shouldn't slow down the typing it's counting.
  const deferred = useDeferredValue(text);
  const stats = useMemo(() => (deferred === null ? null : noteStats(deferred)), [deferred]);
  return (
    <footer className={styles.status} aria-label="About this note">
      <span className={styles.statusStart}>
        <button
          type="button"
          className={styles.statusLink}
          title="Show what links to this note"
          onClick={onShowBacklinks}
        >
          {count(backlinks, 'backlink')}
        </button>
        {source !== null && (
          <button
            type="button"
            className={styles.statusLink}
            aria-pressed={source}
            title={
              source ? 'Back to Live Preview (Cmd+Shift+E)' : 'Show plain Markdown (Cmd+Shift+E)'
            }
            // The caret stays in the note.
            onMouseDown={(event) => event.preventDefault()}
            onClick={onToggleSource}
          >
            Source
          </button>
        )}
      </span>
      {stats && (
        <>
          <span>{count(stats.words, 'word')}</span>
          <span className={styles.statusExtra}>{count(stats.characters, 'character')}</span>
          {stats.minutes > 0 && (
            <span className={styles.statusExtra}>{stats.minutes} min read</span>
          )}
        </>
      )}
      <span
        className={`${styles.statusSave} ${save === 'failed' ? styles.statusFailed : ''}`}
        role="status"
      >
        {SAVE_WORDS[save]}
        {save === 'saving' && <span className={styles.dots} aria-hidden="true" />}
      </span>
    </footer>
  );
}
