import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useApps } from '@/apps/registry';
import type { AppManifest } from '@/apps/types';
import { bestScore } from '@/lib/fuzzy';
import { useLayoutStore } from '@/stores/layout';
import { launchApp } from '@/system/launch';

import { usePanels } from '../panels';

import styles from './Launcher.module.css';
import { FolderPanel, FolderTile } from './LauncherFolder';

const ICON_SIZE = 84;
const CELL_WIDTH = 150;
const CELL_HEIGHT = 136;

/** An app, or a folder of apps that share a group. */
type Item = { app: AppManifest; group?: undefined } | { group: string; apps: AppManifest[] };

const itemName = (item: Item) => item.group ?? item.app.name;

/** A full-screen grid of every app, with search and paging. */
export function Launcher() {
  const open = usePanels((s) => s.open === 'launcher');
  return <AnimatePresence>{open && <LauncherOverlay />}</AnimatePresence>;
}

function LauncherOverlay() {
  const close = usePanels((s) => s.close);
  const viewport = useLayoutStore((s) => s.viewport);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(0);
  const [folder, setFolder] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const columns = Math.max(3, Math.min(7, Math.floor((viewport.width - 80) / CELL_WIDTH)));
  const rows = Math.max(2, Math.min(5, Math.floor((viewport.height - 260) / CELL_HEIGHT)));
  const perPage = columns * rows;

  const allApps = useApps();
  const visible = useMemo(
    () =>
      allApps
        .filter((app) => !app.hidden && !app.unlisted)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allApps],
  );
  // Grouped apps sit in folders, except in search results.
  const items = useMemo<Item[]>(() => {
    if (query.trim()) {
      return visible
        .map((app) => ({ app, score: bestScore(query, [app.name, ...(app.keywords ?? [])]) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((entry) => ({ app: entry.app }));
    }
    const groups = new Map<string, AppManifest[]>();
    const result: Item[] = [];
    for (const app of visible) {
      if (!app.group) result.push({ app });
      else if (groups.has(app.group)) groups.get(app.group)?.push(app);
      else groups.set(app.group, [app]);
    }
    for (const [group, apps] of groups) result.push({ group, apps });
    return result.sort((a, b) => itemName(a).localeCompare(itemName(b)));
  }, [visible, query]);
  const openFolder = items.find((item) => item.group === folder);

  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const currentPage = Math.min(page, pages - 1);
  const pageItems = items.slice(currentPage * perPage, (currentPage + 1) * perPage);
  // A single short page is centred instead of hugging the left column.
  const shownColumns = pages === 1 ? Math.min(columns, Math.max(1, items.length)) : columns;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const launch = (app: AppManifest) => {
    close();
    launchApp(app.id);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (openFolder) setFolder(null);
      else if (query) setQuery('');
      else close();
    } else if (openFolder) {
      return;
    } else if (event.key === 'Enter') {
      const item = pageItems[selected] ?? pageItems[0];
      if (item?.group !== undefined) setFolder(item.group);
      else if (item) launch(item.app);
    } else if (event.key === 'ArrowRight' && !query) {
      setPage((p) => Math.min(pages - 1, p + 1));
    } else if (event.key === 'ArrowLeft' && !query) {
      setPage((p) => Math.max(0, p - 1));
    } else if (event.key === 'ArrowDown' || event.key === 'Tab') {
      event.preventDefault();
      setSelected((s) => Math.min(pageItems.length - 1, s + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((s) => Math.max(0, s - 1));
    }
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -80 || info.velocity.x < -400)
      setPage(Math.min(pages - 1, currentPage + 1));
    else if (info.offset.x > 80 || info.velocity.x > 400) setPage(Math.max(0, currentPage - 1));
  };

  return (
    <motion.div
      className={styles.overlay}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28 }}
      onClick={close}
      onKeyDown={onKeyDown}
      role="dialog"
      aria-label="Launcher"
    >
      <motion.div
        className={styles.content}
        data-dimmed={openFolder ? true : undefined}
        initial={{ scale: 1.08 }}
        animate={{ scale: 1 }}
        exit={{ scale: 1.08 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      >
        <label className={styles.search} onClick={(event) => event.stopPropagation()}>
          <Search size={14} />
          <input
            ref={inputRef}
            value={query}
            placeholder="Search"
            aria-label="Search apps"
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
              setSelected(0);
              setFolder(null);
            }}
          />
        </label>

        <motion.div
          key={`${currentPage}-${query}`}
          className={styles.grid}
          style={{ gridTemplateColumns: `repeat(${shownColumns}, ${CELL_WIDTH}px)` }}
          drag={pages > 1 ? 'x' : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.3}
          onDragEnd={onDragEnd}
          initial={{ opacity: 0.4 }}
          animate={{ opacity: 1 }}
        >
          {pageItems.map((item, index) =>
            item.group !== undefined ? (
              <FolderTile
                key={`group:${item.group}`}
                name={item.group}
                apps={item.apps}
                size={ICON_SIZE}
                index={index}
                selected={!!query && index === selected}
                onOpen={() => setFolder(item.group)}
              />
            ) : (
              <AppButton
                key={item.app.id}
                app={item.app}
                index={index}
                selected={!!query && index === selected}
                onLaunch={launch}
              />
            ),
          )}
          {pageItems.length === 0 && <div className={styles.empty}>No Results</div>}
        </motion.div>

        {pages > 1 && (
          <div className={styles.dots} onClick={(event) => event.stopPropagation()}>
            {Array.from({ length: pages }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Page ${i + 1}`}
                className={styles.dot}
                data-active={i === currentPage || undefined}
                onClick={() => setPage(i)}
              />
            ))}
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {openFolder?.group !== undefined && (
          <FolderPanel
            name={openFolder.group}
            apps={openFolder.apps}
            iconSize={ICON_SIZE}
            cellWidth={CELL_WIDTH}
            onLaunch={launch}
            onClose={() => setFolder(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function AppButton({
  app,
  index,
  selected,
  onLaunch,
}: {
  app: AppManifest;
  index: number;
  selected: boolean;
  onLaunch: (app: AppManifest) => void;
}) {
  return (
    <motion.button
      type="button"
      className={styles.app}
      data-selected={selected || undefined}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        delay: Math.min(index * 0.012, 0.2),
        type: 'spring',
        stiffness: 380,
        damping: 28,
      }}
      whileTap={{ scale: 0.9 }}
      onClick={(event) => {
        event.stopPropagation();
        onLaunch(app);
      }}
    >
      <app.icon size={ICON_SIZE} />
      <span>{app.name}</span>
    </motion.button>
  );
}
