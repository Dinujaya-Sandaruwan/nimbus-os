import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { createElement, useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { Avatar } from '@/components/avatar/Avatar';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { useSessionStore } from '@/stores/session';

import { findPane, matchesPane, PANES } from './panes';
import styles from './Settings.module.css';

export default function SettingsApp({ args }: AppProps) {
  const window = useWindow();
  const displayName = useSessionStore((s) => s.displayName);
  const [history, setHistory] = useState(() => ({ stack: [findPane(args?.pane).id], index: 0 }));
  const [query, setQuery] = useState('');
  const pane = findPane(history.stack[history.index]);
  const visible = PANES.filter((p) => matchesPane(p, query));

  const open = (id: string) =>
    setHistory((h) => {
      if (h.stack[h.index] === id) return h;
      const stack = [...h.stack.slice(0, h.index + 1), id];
      return { stack, index: stack.length - 1 };
    });

  // Launching Settings again with a pane (e.g. "Change Wallpaper…") shows it.
  const requested = typeof args?.pane === 'string' ? args.pane : null;
  const [handled, setHandled] = useState(requested);
  if (requested !== handled) {
    setHandled(requested);
    if (requested) open(requested);
  }

  useEffect(() => {
    window.setTitle(pane.title);
  }, [pane.title, window]);

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'View',
        entries: PANES.map((p) => ({
          label: p.title,
          checked: p.id === pane.id,
          onSelect: () => open(p.id),
        })),
      },
    ],
    [pane.id],
  );
  useAppMenus(window.id, menus);

  return (
    <div className={styles.settings}>
      <nav
        className={styles.sidebar}
        aria-label="Settings"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) window.startDrag(event);
        }}
      >
        <label className={styles.search}>
          <Search size={13} />
          <input
            type="search"
            placeholder="Search"
            aria-label="Search settings"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              const first = visible[0];
              if (event.key === 'Enter' && first) open(first.id);
            }}
          />
        </label>
        <button type="button" className={styles.account} onClick={() => open('users')}>
          <Avatar name={displayName} size={36} />
          <span>
            <strong>{displayName}</strong>
            <small>Nimbus Account</small>
          </span>
        </button>
        <div className={styles.paneList}>
          {visible.map((p) => (
            <button
              key={p.id}
              type="button"
              className={styles.paneItem}
              data-active={p.id === pane.id || undefined}
              onClick={() => open(p.id)}
            >
              <span className={styles.paneIcon} style={{ background: p.color }}>
                <p.icon size={14} strokeWidth={2.2} />
              </span>
              {p.title}
            </button>
          ))}
          {visible.length === 0 && <p className={styles.noResults}>No results</p>}
        </div>
      </nav>
      <main className={styles.main}>
        <header
          className={styles.header}
          onPointerDown={(event) => {
            if (!(event.target as HTMLElement).closest('button')) window.startDrag(event);
          }}
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button')) window.toggleMaximize();
          }}
        >
          <button
            type="button"
            className={styles.navButton}
            aria-label="Back"
            disabled={history.index === 0}
            onClick={() => setHistory((h) => ({ ...h, index: h.index - 1 }))}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            type="button"
            className={styles.navButton}
            aria-label="Forward"
            disabled={history.index >= history.stack.length - 1}
            onClick={() => setHistory((h) => ({ ...h, index: h.index + 1 }))}
          >
            <ChevronRight size={17} />
          </button>
          <h1>{pane.title}</h1>
        </header>
        <div className={styles.content} key={pane.id}>
          {createElement(pane.component)}
        </div>
      </main>
    </div>
  );
}
