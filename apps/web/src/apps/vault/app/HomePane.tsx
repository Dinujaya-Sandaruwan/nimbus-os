import { CalendarDays, FilePlus, Search } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';

import { ageOf } from '../shared/age';
import type { LinkGraph } from '../shared/links';
import { folderOf, noteTitle, quietPath } from '../shared/resolve';
import type { IndexSnapshot, VaultNavigator } from '../shared/types';
import { PendingButton, Skeleton } from '../shared/ui';
import { takeFocus } from '../shared/ui/focus';

import styles from './Workspace.module.css';

interface HomePaneProps {
  snapshot: IndexSnapshot;
  links: LinkGraph;
  recents: readonly string[];
  nav: VaultNavigator;
  onSwitcher: () => void;
  onNewNote: () => Promise<void>;
  onToday: () => Promise<void>;
}

const SHOWN = 10;

const counting = new Intl.NumberFormat();

function Stat({ value, one, many = `${one}s` }: { value: number; one: string; many?: string }) {
  return (
    <div>
      <dd>{counting.format(value)}</dd>
      <dt>{value === 1 ? one : many}</dt>
    </div>
  );
}

/** What shows with no note open: a way into the vault, and where you last were. */
export function HomePane({
  snapshot,
  links,
  recents,
  nav,
  onSwitcher,
  onNewNote,
  onToday,
}: HomePaneProps) {
  const { files, folders, filesVersion, listed, root } = snapshot;
  // Off the New Tab button, so Tab goes on through the page and Space doesn't open another.
  const home = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (home.current) takeFocus(home.current, { gently: true });
  }, []);
  const shown = useMemo(() => {
    const known = recents.filter((rel) => files.has(rel));
    const newest = [...files.values()]
      .filter((file) => file.isNote && !known.includes(file.rel))
      .sort((a, b) => b.mtime - a.mtime)
      .map((file) => file.rel);
    // Where you last were makes the list, then what changed most lately, to always fill it.
    // Newest first, so the ages beside them read in order.
    return [...known, ...newest]
      .slice(0, SHOWN)
      .sort((a, b) => (files.get(b)?.mtime ?? 0) - (files.get(a)?.mtime ?? 0));
    // The map changes in place; the version says when.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recents, files, filesVersion]);
  const noteCount = useMemo(
    () => [...files.values()].filter((file) => file.isNote).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [files, filesVersion],
  );
  const linkCount = useMemo(() => {
    let total = 0;
    for (const out of links.outgoing.values()) total += out.length;
    return total;
  }, [links]);

  return (
    <div ref={home} className={styles.home} tabIndex={-1} data-pane-focus>
      <div className={styles.homeInner}>
        <h1>{root.slice(root.lastIndexOf('/') + 1) || root}</h1>
        {listed ? (
          <dl className={styles.homeStats} aria-label="This vault">
            <Stat value={noteCount} one="note" />
            <Stat value={[...folders].filter(Boolean).length} one="folder" />
            <Stat value={links.tags.size} one="tag" />
            <Stat value={linkCount} one="link" />
          </dl>
        ) : (
          <p role="status">{`Finding notes, ${noteCount} so far`}</p>
        )}
        <div className={styles.homeActions}>
          <PendingButton primary icon={<CalendarDays size={13} />} onClick={onToday}>
            Today’s note
          </PendingButton>
          <PendingButton icon={<FilePlus size={13} />} onClick={onNewNote}>
            New note
          </PendingButton>
          <PendingButton icon={<Search size={13} />} onClick={onSwitcher}>
            Open a note
          </PendingButton>
        </div>
        {shown.length > 0 ? (
          <>
            <h2 className={styles.homeHeading}>Recent</h2>
            <ul className={styles.recents} aria-label="Recent notes">
              {shown.map((rel) => {
                const file = files.get(rel);
                const folder = folderOf(rel);
                return (
                  <li key={rel}>
                    <button type="button" title={rel} onClick={() => void nav.open(rel)}>
                      <span className={styles.recentName}>{noteTitle(rel)}</span>
                      {folder && <span className={styles.recentFolder}>{quietPath(folder)}</span>}
                      {file && <span className={styles.recentAge}>{ageOf(file.mtime)}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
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
