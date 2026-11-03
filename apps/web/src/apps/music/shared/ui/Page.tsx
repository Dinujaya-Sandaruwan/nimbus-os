/** What every page of Music has at the top, and the buttons that start a whole list. */
import { ArrowDownUp, LayoutGrid, List, Play, Shuffle } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import { usePlayerStore, type Track } from '@/stores/player';

import type { SortKey } from '../model';
import { playInOrder, shufflePlay } from '../playback';
import { setLayout, setSort, useMusicStore } from '../store';
import { useDelayed } from '../usePending';

import { Spinner } from './Spinner';
import styles from './Page.module.css';

export function PageHeader({
  title,
  subtitle,
  art,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  art?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <header className={styles.header} data-art={art ? true : undefined}>
      {art && <div className={styles.headerArt}>{art}</div>}
      <div className={styles.headerText}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </header>
  );
}

/**
 * Shuffle Play and Play for a list. The pressed button shows a ring until
 * the song starts; the buttons keep their size while it does.
 */
export function PlayActions({
  tracks,
  large,
  children,
}: {
  tracks: Track[];
  large?: boolean;
  children?: ReactNode;
}) {
  const [pressed, setPressed] = useState<'shuffle' | 'play' | null>(null);
  const status = usePlayerStore((s) => s.status);
  const waiting = pressed !== null && status === 'loading';
  const showing = useDelayed(waiting);

  // Once this start is over, later songs loading aren't this button's business.
  useEffect(() => {
    if (!pressed || status === 'loading') return;
    const timer = setTimeout(() => setPressed(null), 0);
    return () => clearTimeout(timer);
  }, [pressed, status]);

  const press = (which: 'shuffle' | 'play') => {
    setPressed(which);
    if (which === 'shuffle') shufflePlay(tracks);
    else playInOrder(tracks);
  };
  const size = large ? 16 : 14;
  return (
    <div className={styles.actions} data-large={large || undefined}>
      <button
        type="button"
        className={styles.primary}
        disabled={!tracks.length}
        aria-busy={waiting && pressed === 'shuffle'}
        onClick={() => press('shuffle')}
      >
        {showing && pressed === 'shuffle' ? <Spinner size={size} /> : <Shuffle size={size} />}
        Shuffle Play
      </button>
      <button
        type="button"
        className={styles.secondary}
        disabled={!tracks.length}
        aria-busy={waiting && pressed === 'play'}
        onClick={() => press('play')}
      >
        {showing && pressed === 'play' ? (
          <Spinner size={size} />
        ) : (
          <Play size={size} fill="currentColor" strokeWidth={0} />
        )}
        Play
      </button>
      {children}
    </div>
  );
}

export function LayoutToggle() {
  const layout = useMusicStore((s) => s.layout);
  return (
    <div className={styles.toggle} role="group" aria-label="Layout">
      <button
        type="button"
        aria-label="Covers"
        title="Covers"
        aria-pressed={layout === 'grid'}
        onClick={() => setLayout('grid')}
      >
        <LayoutGrid size={14} />
      </button>
      <button
        type="button"
        aria-label="List"
        title="List"
        aria-pressed={layout === 'list'}
        onClick={() => setLayout('list')}
      >
        <List size={14} />
      </button>
    </div>
  );
}

export function SectionHeading({ children, tools }: { children: ReactNode; tools?: ReactNode }) {
  return (
    <div className={styles.sectionHeading}>
      <h2>{children}</h2>
      {tools}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      {icon}
      <h2>{title}</h2>
      {children}
    </div>
  );
}

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'duration', label: 'Time' },
];

export function SortMenu() {
  const sort = useMusicStore((s) => s.sort);
  const name = SORTS.find((s) => s.key === sort.key)?.label ?? 'Title';
  return (
    <button
      type="button"
      className={styles.sort}
      aria-haspopup="menu"
      onClick={(event) =>
        openContextMenu(
          event,
          SORTS.map(({ key, label }) => ({
            label,
            checked: sort.key === key,
            onSelect: () => setSort(key),
          })),
        )
      }
    >
      <ArrowDownUp size={13} /> {name}
      {sort.descending ? ' (reversed)' : ''}
    </button>
  );
}
