import { FilePlus, Search } from 'lucide-react';
import { useMemo } from 'react';

import { noteTitle } from '../shared/resolve';
import type { IndexSnapshot, VaultNavigator } from '../shared/types';
import { PendingButton, Skeleton } from '../shared/ui';

import styles from './Workspace.module.css';

interface HomePaneProps {
  snapshot: IndexSnapshot;
  recents: readonly string[];
  nav: VaultNavigator;
  onSwitcher: () => void;
  onNewNote: () => Promise<void>;
}

const SHOWN = 8;

/** What shows with no note open: a way into the vault, and where you last were. */
export function HomePane({ snapshot, recents, nav, onSwitcher, onNewNote }: HomePaneProps) {
  const { files, filesVersion, listed, root } = snapshot;
  const shown = useMemo(() => {
    const known = recents.filter((rel) => files.has(rel));
    if (known.length) return known.slice(0, SHOWN);
    return [...files.values()]
      .filter((file) => file.isNote)
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, SHOWN)
      .map((file) => file.rel);
    // The map changes in place; the version says when.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recents, files, filesVersion]);
  const noteCount = useMemo(
    () => [...files.values()].filter((file) => file.isNote).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [files, filesVersion],
  );

  return (
    <div className={styles.home}>
      <div className={styles.homeInner}>
        <h1>{root.slice(root.lastIndexOf('/') + 1) || root}</h1>
        <p role="status">
          {listed
            ? `${noteCount} ${noteCount === 1 ? 'note' : 'notes'}`
            : `Finding notes, ${noteCount} so far`}
        </p>
        <div className={styles.homeActions}>
          <PendingButton primary icon={<Search size={13} />} onClick={onSwitcher}>
            Open a note
          </PendingButton>
          <PendingButton icon={<FilePlus size={13} />} onClick={onNewNote}>
            New note
          </PendingButton>
        </div>
        {shown.length > 0 ? (
          <ul className={styles.recents} aria-label="Recent notes">
            {shown.map((rel) => (
              <li key={rel}>
                <button type="button" title={rel} onClick={() => void nav.open(rel)}>
                  {noteTitle(rel)}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          !listed && <Skeleton />
        )}
        {listed && noteCount === 0 && (
          <p className={styles.homeHint}>This vault has no notes yet. New note makes the first.</p>
        )}
      </div>
    </div>
  );
}
