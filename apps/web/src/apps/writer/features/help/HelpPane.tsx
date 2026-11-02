import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { keyLabel } from '@/components/office/keys';
import { TaskPane } from '@/components/office/TaskPane';

import { searchHelp, type HelpTopic } from './help';
import styles from './Help.module.css';

/**
 * Word's Help pane, docked at the right: the shortcuts and tips for what
 * Writer does, by topic, with a box that searches them. The topics are
 * the app's, gathered from the features that own each shortcut.
 */
export function HelpPane({
  topics,
  initialQuery = '',
  onClose,
}: {
  topics: readonly HelpTopic[];
  /** What to search for on opening, as the Search box's Get Help asks. */
  initialQuery?: string;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const input = useRef<HTMLInputElement>(null);
  const shown = useMemo(() => searchHelp(topics, query), [topics, query]);

  useEffect(() => input.current?.focus(), []);

  return (
    <TaskPane title="Help" onClose={onClose}>
      <div className={styles.search}>
        <input
          ref={input}
          className={styles.box}
          type="search"
          placeholder="Search help"
          aria-label="Search help"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {!query && <Search className={styles.glass} size={14} aria-hidden />}
      </div>
      {shown.length === 0 && <p className={styles.none}>No help matches "{query}".</p>}
      {shown.map((topic) => (
        <section key={topic.title} className={styles.topic} aria-label={topic.title}>
          <h3>{topic.title}</h3>
          {topic.entries.map((entry) => (
            <div key={entry.label}>
              <div className={styles.entry}>
                <span>{entry.label}</span>
                {entry.keys && <kbd className={styles.keys}>{keyLabel(entry.keys)}</kbd>}
              </div>
              {entry.text && <p className={styles.text}>{entry.text}</p>}
            </div>
          ))}
        </section>
      ))}
    </TaskPane>
  );
}
