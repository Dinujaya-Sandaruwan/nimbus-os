import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, FolderPlus, HardDrive } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { sidebarSections } from '@/apps/files/sidebar-items';
import { sortEntries } from '@/apps/files/sort';
import { FileIcon } from '@/icons/files/FileIcon';
import { confirm } from '@/stores/dialogs';
import {
  closeFileDialog,
  rememberDirectory,
  startDirectory,
  useFileDialogStore,
  type OpenFileDialog,
} from '@/stores/file-dialogs';
import { useLayoutStore } from '@/stores/layout';
import { useSessionStore } from '@/stores/session';
import { useWindowsStore } from '@/stores/windows';
import { useDirectory, type FileEntry } from '@/system/fs';
import { newFolder } from '@/system/fs/operations';
import { basename, dirname, join } from '@/system/fs/paths';

import styles from './FileDialog.module.css';

const WIDTH = 620;
const HEIGHT = 420;

const isFolder = (entry: FileEntry) =>
  entry.type === 'directory' || (entry.type === 'symlink' && entry.targetType === 'directory');

/** Ancestors of a path for the location bar, starting at Home inside it. */
function ancestors(path: string, home: string): string[] {
  const parts = path.split('/').filter(Boolean);
  const all = ['/', ...parts.map((_, i) => `/${parts.slice(0, i + 1).join('/')}`)];
  const homeIndex = all.indexOf(home);
  return homeIndex === -1 ? all : all.slice(homeIndex);
}

function Panel({ dialog }: { dialog: OpenFileDialog }) {
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;
  const [history, setHistory] = useState(() => ({
    stack: [startDirectory(dialog, home)],
    index: 0,
  }));
  const dir = history.stack[history.index] ?? home;
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState(dialog.defaultName ?? '');
  const nameRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const directory = useDirectory(dir);
  const saving = dialog.mode === 'save';

  const entries = useMemo(
    () =>
      sortEntries(
        directory.entries.filter((e) => !e.name.startsWith('.')),
        { key: 'name', direction: 1 },
      ),
    [directory.entries],
  );

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const restore = () => {
      if (previous?.isConnected) previous.focus();
    };
    if (!saving) {
      listRef.current?.focus();
      return restore;
    }
    const input = nameRef.current;
    if (input) {
      input.focus();
      // Select the name without its extension, ready to type over.
      const dot = input.value.lastIndexOf('.');
      input.setSelectionRange(0, dot > 0 ? dot : input.value.length);
    }
    return restore;
  }, [saving]);

  const navigate = (path: string) => {
    setSelected(null);
    setHistory((h) => {
      if (h.stack[h.index] === path) return h;
      const stack = [...h.stack.slice(0, h.index + 1), path];
      return { stack, index: stack.length - 1 };
    });
  };

  const selectable = (entry: FileEntry) =>
    isFolder(entry) || saving || (dialog.accept?.(entry) ?? true);
  const selectedEntry = entries.find((e) => e.path === selected);

  const finish = (path: string | null) => {
    if (path) rememberDirectory(dirname(path));
    closeFileDialog(dialog.id, path);
  };

  const accept = async () => {
    if (saving) {
      const clean = name.trim();
      if (!clean || clean.includes('/')) return;
      const target = join(dir, clean);
      const existing = entries.find((e) => e.name === clean);
      if (existing && isFolder(existing)) {
        navigate(existing.path);
        return;
      }
      if (existing) {
        const replace = await confirm({
          title: `“${clean}” already exists. Do you want to replace it?`,
          message: 'Replacing it will overwrite its current contents.',
          confirmLabel: 'Replace',
          destructive: true,
          windowId: dialog.windowId,
        });
        if (!replace) return;
      }
      finish(target);
      return;
    }
    if (!selectedEntry) return;
    if (isFolder(selectedEntry)) navigate(selectedEntry.path);
    else if (selectable(selectedEntry)) finish(selectedEntry.path);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish(null);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      void accept();
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !event.altKey) {
      if ((event.target as HTMLElement).tagName === 'INPUT') return;
      event.preventDefault();
      const index = entries.findIndex((e) => e.path === selected);
      const next =
        entries[
          Math.max(0, Math.min(entries.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))
        ];
      if (next) {
        setSelected(next.path);
        listRef.current
          ?.querySelector(`[data-path="${CSS.escape(next.path)}"]`)
          ?.scrollIntoView({ block: 'nearest' });
      }
    } else if (event.key === 'ArrowUp' && event.altKey) {
      event.preventDefault();
      navigate(dirname(dir));
    }
  };

  const places = [
    ...(sidebarSections(home)[0]?.items ?? []),
    { label: 'Nimbus Disk', path: '/', icon: <HardDrive size={15} /> },
  ];
  const confirmLabel = dialog.acceptLabel ?? (saving ? 'Save' : 'Open');
  const canAccept = saving
    ? name.trim() !== '' && !name.includes('/')
    : selectedEntry !== undefined && selectable(selectedEntry);

  return (
    <div
      className={styles.panel}
      onKeyDown={onKeyDown}
      role="dialog"
      aria-label={dialog.title ?? confirmLabel}
    >
      {saving && (
        <label className={styles.saveRow}>
          <span>Save As:</span>
          <input
            ref={nameRef}
            value={name}
            spellCheck={false}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
      )}
      <div className={styles.toolbar}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Back"
          disabled={history.index === 0}
          onClick={() => setHistory((h) => ({ ...h, index: h.index - 1 }))}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Forward"
          disabled={history.index >= history.stack.length - 1}
          onClick={() => setHistory((h) => ({ ...h, index: h.index + 1 }))}
        >
          <ChevronRight size={16} />
        </button>
        <div className={styles.crumbs} aria-label="Location">
          {ancestors(dir, home).map((path) => (
            <button key={path} type="button" onClick={() => navigate(path)}>
              {path === '/' ? 'Nimbus Disk' : path === home ? 'Home' : basename(path)}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.body}>
        <nav className={styles.places} aria-label="Places">
          {places.map((place) => (
            <button
              key={place.path}
              type="button"
              data-active={place.path === dir || undefined}
              onClick={() => navigate(place.path)}
            >
              <span className={styles.placeIcon}>{place.icon}</span>
              {place.label}
            </button>
          ))}
        </nav>
        <div ref={listRef} className={styles.list} tabIndex={-1} role="listbox" aria-label="Files">
          {directory.error && <div className={styles.message}>{directory.error}</div>}
          {entries.map((entry) => (
            <div
              key={entry.path}
              role="option"
              aria-selected={entry.path === selected}
              aria-disabled={!selectable(entry) || undefined}
              data-path={entry.path}
              className={styles.row}
              onClick={() => {
                if (!selectable(entry)) return;
                setSelected(entry.path);
                if (saving && !isFolder(entry)) setName(entry.name);
              }}
              onDoubleClick={() => {
                if (isFolder(entry)) navigate(entry.path);
                else if (!saving && selectable(entry)) finish(entry.path);
              }}
            >
              <FileIcon entry={entry} size={18} home={home} />
              <span className={styles.name}>{entry.name}</span>
              <span className={styles.date}>
                {new Date(entry.mtime).toLocaleDateString([], {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>
          ))}
          {!directory.loading && !directory.error && entries.length === 0 && (
            <div className={styles.message}>This folder is empty.</div>
          )}
        </div>
      </div>
      <div className={styles.footer}>
        <button
          type="button"
          className={styles.button}
          onClick={() =>
            void newFolder(dir).then((created) => {
              if (created) navigate(created);
            })
          }
        >
          <FolderPlus size={14} /> New Folder
        </button>
        <span className={styles.spacer} />
        <button type="button" className={styles.button} onClick={() => finish(null)}>
          Cancel
        </button>
        <button
          type="button"
          className={styles.button}
          data-primary
          disabled={!canAccept}
          onClick={() => void accept()}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

/** Shows the current Open or Save panel over its window. */
export function FileDialogLayer() {
  const dialog = useFileDialogStore((s) => s.dialog);
  const owner = useWindowsStore((s) => (dialog?.windowId ? s.windows[dialog.windowId] : undefined));
  const viewport = useLayoutStore((s) => s.viewport);

  const width = Math.min(WIDTH, viewport.width - 24);
  const height = Math.min(HEIGHT, viewport.height - 80);
  const left = owner
    ? Math.min(
        Math.max(8, owner.bounds.x + (owner.bounds.width - width) / 2),
        viewport.width - width - 8,
      )
    : (viewport.width - width) / 2;
  const top = owner ? Math.max(32, owner.bounds.y + 40) : (viewport.height - height) / 3;

  return (
    <AnimatePresence>
      {dialog && (
        <motion.div
          key={dialog.id}
          className={styles.backdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <motion.div
            className={styles.sheet}
            style={{ left, top, width, height }}
            initial={{ y: -14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -10, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
          >
            <Panel dialog={dialog} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
