import { AnimatePresence } from 'framer-motion';
import {
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Pencil,
  Scissors,
  SquareTerminal,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { formatBytes } from '@/lib/format';
import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { useFileClipboard } from '@/stores/file-clipboard';
import { fs, useDirectory, type FileEntry } from '@/system/fs';
import { basename, dirname, displayPath, join } from '@/system/fs/paths';
import { emptyTrash, restoreFromTrash, trashFilesDir } from '@/system/fs/trash';
import { launchApp } from '@/system/launch';
import { appsFor, openPath, openWith } from '@/system/open';

import styles from './Files.module.css';
import { GetInfo } from './GetInfo';
import {
  download,
  duplicate,
  importFiles,
  newFolder,
  newTextFile,
  renameItem,
  transfer,
  trash,
} from './operations';
import { QuickLook } from './QuickLook';
import { Sidebar } from './Sidebar';
import { sortEntries, type SortKey, type SortOrder } from './sort';
import { Toolbar, type ViewMode } from './Toolbar';
import { useSelection } from './useSelection';
import { useThumbnails } from './useThumbnails';
import { GridView, ListView, type ItemHandlers } from './views';

/** MIME type used to drag paths between Files windows and the desktop. */
export const PATHS_MIME = 'application/x-nimbus-paths';

function draggedPaths(event: React.DragEvent): string[] | null {
  const raw = event.dataTransfer.getData(PATHS_MIME);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return null;
  }
}

function canAccept(event: React.DragEvent): boolean {
  const types = event.dataTransfer.types;
  return types.includes(PATHS_MIME) || types.includes('Files');
}

export default function FilesApp({ args }: AppProps) {
  const window = useWindow();
  const home = fs.home();
  const start = typeof args?.path === 'string' ? args.path : home;
  const [history, setHistory] = useState({ stack: [start], index: 0 });
  const path = history.stack[history.index] ?? home;
  const [view, setView] = useState<ViewMode>('grid');
  const [sort, setSort] = useState<SortOrder>({ key: 'name', direction: 1 });
  const [showHidden, setShowHidden] = useState(false);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FileEntry[] | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [preview, setPreview] = useState<FileEntry | null>(null);
  const [info, setInfo] = useState<FileEntry | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const clipboard = useFileClipboard();

  const directory = useDirectory(query ? null : path);
  const inTrash = path === trashFilesDir(home);

  // Searching looks through the current folder and everything below it.
  useEffect(() => {
    if (!query.trim()) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fs.search(query, [path], 200).then(
        (results) => !cancelled && setSearchResults(results),
        () => !cancelled && setSearchResults([]),
      );
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, path]);

  const entries = useMemo(() => {
    const source = query ? (searchResults ?? []) : directory.entries;
    const visible = showHidden || query ? source : source.filter((e) => !e.name.startsWith('.'));
    return sortEntries(visible, sort);
  }, [query, searchResults, directory.entries, showHidden, sort]);

  const order = useMemo(() => entries.map((e) => e.path), [entries]);
  const selection = useSelection(order);
  const thumbnails = useThumbnails(entries);
  const selectedEntries = entries.filter((e) => selection.selected.has(e.path));

  const title = query
    ? `Searching “${query}”`
    : path === '/'
      ? 'Nimbus Disk'
      : path === trashFilesDir(home)
        ? 'Trash'
        : basename(path) || '/';
  useEffect(() => {
    window.setTitle(title);
  }, [title, window]);

  /* ------------------------------------------------------ navigation */

  const navigate = useCallback((next: string) => {
    setQuery('');
    setSearchResults(null);
    setHistory((h) => {
      if (h.stack[h.index] === next) return h;
      const stack = [...h.stack.slice(0, h.index + 1), next];
      return { stack, index: stack.length - 1 };
    });
  }, []);

  const goBack = () => setHistory((h) => ({ ...h, index: Math.max(0, h.index - 1) }));
  const goForward = () =>
    setHistory((h) => ({ ...h, index: Math.min(h.stack.length - 1, h.index + 1) }));

  // Clear the selection when the folder changes.
  const clearSelection = selection.clear;
  useEffect(() => {
    clearSelection();
  }, [path, clearSelection]);

  const open = (entry: FileEntry) => {
    if (
      entry.type === 'directory' ||
      (entry.type === 'symlink' && entry.targetType === 'directory')
    ) {
      navigate(entry.path);
    } else {
      void openPath(entry.path);
    }
  };

  /* ------------------------------------------------------ operations */

  const targets = (entry?: FileEntry) =>
    entry && !selection.selected.has(entry.path) ? [entry.path] : [...selection.selected];

  const createFolder = async () => {
    const created = await newFolder(path);
    if (created) {
      selection.set([created], created);
      setRenaming(created);
    }
  };

  const paste = async () => {
    if (!clipboard.paths.length) return;
    const done = await transfer(clipboard.paths, path, clipboard.mode === 'cut' ? 'move' : 'copy');
    if (clipboard.mode === 'cut') clipboard.clear();
    selection.set(done, done[0] ?? null);
  };

  const remove = async (paths: string[]) => {
    if (!paths.length) return;
    if (inTrash) {
      for (const p of paths) await fs.remove(p).catch(() => undefined);
    } else {
      await trash(paths);
    }
    selection.clear();
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const written = await importFiles([...files], path);
    selection.set(written, written[0] ?? null);
  };

  /* ---------------------------------------------------- context menus */

  const itemMenu = (entry: FileEntry): MenuEntry[] => {
    const paths = targets(entry);
    const single = paths.length === 1;
    const openWithApps = appsFor(entry);
    const trashed = inTrash;
    return [
      { label: 'Open', icon: <FolderOpen size={14} />, onSelect: () => open(entry) },
      ...(openWithApps.length > 1 && single
        ? [
            {
              label: 'Open With',
              icon: <ExternalLink size={14} />,
              submenu: openWithApps.map((app) => ({
                label: app.name,
                onSelect: () => openWith(app.id, entry.path),
              })),
            },
          ]
        : []),
      { type: 'separator' },
      ...(trashed
        ? [
            {
              label: 'Put Back',
              icon: <Undo2 size={14} />,
              onSelect: () => {
                for (const p of paths) void restoreFromTrash(basename(p));
              },
            },
            { label: 'Delete Immediately', danger: true, onSelect: () => void remove(paths) },
          ]
        : [
            {
              label: 'Move to Trash',
              icon: <Trash2 size={14} />,
              onSelect: () => void remove(paths),
            },
          ]),
      { type: 'separator' },
      { label: 'Get Info', onSelect: () => setInfo(entry) },
      {
        label: 'Rename',
        icon: <Pencil size={14} />,
        disabled: !single,
        onSelect: () => setRenaming(entry.path),
      },
      { label: 'Duplicate', onSelect: () => void duplicate(paths).then((d) => selection.set(d)) },
      { type: 'separator' },
      { label: 'Copy', icon: <Copy size={14} />, onSelect: () => clipboard.set(paths, 'copy') },
      { label: 'Cut', icon: <Scissors size={14} />, onSelect: () => clipboard.set(paths, 'cut') },
      { label: 'Copy Path', onSelect: () => void navigator.clipboard.writeText(paths.join('\n')) },
      { type: 'separator' },
      {
        label: 'Download',
        icon: <Download size={14} />,
        disabled: !single || entry.type === 'directory',
        onSelect: () => void download(entry.path),
      },
      {
        label: 'Open in Terminal',
        icon: <SquareTerminal size={14} />,
        onSelect: () =>
          launchApp('terminal', {
            path: entry.type === 'directory' ? entry.path : dirname(entry.path),
          }),
      },
    ];
  };

  const backgroundMenu = (): MenuEntry[] => [
    { label: 'New Folder', icon: <FolderPlus size={14} />, onSelect: () => void createFolder() },
    {
      label: 'New Text File',
      icon: <FilePlus size={14} />,
      onSelect: () =>
        void newTextFile(path).then((created) => {
          if (created) {
            selection.set([created], created);
            setRenaming(created);
          }
        }),
    },
    {
      label: 'Upload Files…',
      icon: <Upload size={14} />,
      onSelect: () => uploadRef.current?.click(),
    },
    { type: 'separator' },
    {
      label: 'Paste',
      icon: <ClipboardPaste size={14} />,
      disabled: clipboard.paths.length === 0,
      onSelect: () => void paste(),
    },
    { type: 'separator' },
    ...(inTrash ? [{ label: 'Empty Trash', danger: true, onSelect: () => void emptyTrash() }] : []),
    {
      label: 'Open in Terminal',
      icon: <SquareTerminal size={14} />,
      onSelect: () => launchApp('terminal', { path }),
    },
    {
      label: 'View',
      submenu: [
        { label: 'as Icons', checked: view === 'grid', onSelect: () => setView('grid') },
        { label: 'as List', checked: view === 'list', onSelect: () => setView('list') },
        { type: 'separator' },
        {
          label: 'Show Hidden Files',
          checked: showHidden,
          onSelect: () => setShowHidden((v) => !v),
        },
      ],
    },
  ];

  /* --------------------------------------------------- menu bar menus */

  const menus = useMemo<MenuBarMenu[]>(
    () => {
      const paths = [...selection.selected];
      const first = selectedEntries[0];
      const none = paths.length === 0;
      return [
        {
          label: 'File',
          entries: [
            { label: 'New Folder', shortcut: '⌥⇧N', onSelect: () => void createFolder() },
            { label: 'New Text File', onSelect: () => void newTextFile(path) },
            { label: 'Upload Files…', onSelect: () => uploadRef.current?.click() },
            { type: 'separator' },
            {
              label: 'Open',
              shortcut: '⌥↓',
              disabled: !first,
              onSelect: () => first && open(first),
            },
            {
              label: 'Quick Look',
              shortcut: 'Space',
              disabled: !first,
              onSelect: () => first && setPreview(first),
            },
            {
              label: 'Get Info',
              shortcut: '⌥I',
              disabled: !first,
              onSelect: () => first && setInfo(first),
            },
            {
              label: 'Rename',
              shortcut: 'F2',
              disabled: paths.length !== 1,
              onSelect: () => first && setRenaming(first.path),
            },
          ],
        },
        {
          label: 'Edit',
          replace: true,
          entries: [
            {
              label: 'Cut',
              shortcut: '⌥X',
              disabled: none,
              onSelect: () => clipboard.set(paths, 'cut'),
            },
            {
              label: 'Copy',
              shortcut: '⌥C',
              disabled: none,
              onSelect: () => clipboard.set(paths, 'copy'),
            },
            {
              label: 'Paste',
              shortcut: '⌥V',
              disabled: clipboard.paths.length === 0,
              onSelect: () => void paste(),
            },
            { label: 'Select All', shortcut: '⌥A', onSelect: selection.all },
            { type: 'separator' },
            {
              label: 'Duplicate',
              disabled: none,
              onSelect: () => void duplicate(paths).then((d) => selection.set(d)),
            },
            {
              label: inTrash ? 'Delete Immediately' : 'Move to Trash',
              shortcut: '⌫',
              disabled: none,
              onSelect: () => void remove(paths),
            },
          ],
        },
        {
          label: 'View',
          entries: [
            { label: 'as Icons', checked: view === 'grid', onSelect: () => setView('grid') },
            { label: 'as List', checked: view === 'list', onSelect: () => setView('list') },
            { type: 'separator' },
            {
              label: 'Show Hidden Files',
              checked: showHidden,
              onSelect: () => setShowHidden((v) => !v),
            },
          ],
        },
        {
          label: 'Go',
          entries: [
            { label: 'Back', shortcut: '⌥[', onSelect: goBack },
            { label: 'Forward', shortcut: '⌥]', onSelect: goForward },
            {
              label: 'Enclosing Folder',
              shortcut: '⌥↑',
              onSelect: () => navigate(dirname(path)),
            },
            { type: 'separator' },
            { label: 'Home', onSelect: () => navigate(home) },
            { label: 'Desktop', onSelect: () => navigate(join(home, 'Desktop')) },
            { label: 'Documents', onSelect: () => navigate(join(home, 'Documents')) },
            { label: 'Downloads', onSelect: () => navigate(join(home, 'Downloads')) },
            { label: 'Nimbus Disk', onSelect: () => navigate('/') },
            { label: 'Trash', onSelect: () => navigate(trashFilesDir(home)) },
          ],
        },
      ];
    },
    // The entries' handlers read the latest render's state; these are the
    // values that change what the menus show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, showHidden, path, home, selection.selected, clipboard.paths, inTrash],
  );
  useAppMenus(window.id, menus);

  /* ---------------------------------------------------- drag and drop */

  const dropInto = async (event: React.DragEvent, dir: string) => {
    event.preventDefault();
    setDropTarget(null);
    const paths = draggedPaths(event);
    if (paths) {
      const copy = event.altKey || event.ctrlKey;
      await transfer(paths, dir, copy ? 'copy' : 'move');
    } else if (event.dataTransfer.files.length) {
      await importFiles([...event.dataTransfer.files], dir);
    }
  };

  const handlers: ItemHandlers = {
    selected: selection.selected,
    renaming,
    dropTarget,
    cutPaths: new Set(clipboard.mode === 'cut' ? clipboard.paths : []),
    thumbnails,
    home,
    onItemPointerDown: (entry, event) => {
      if (event.button === 2 && selection.selected.has(entry.path)) return;
      if (event.button !== 0 && event.button !== 2) return;
      event.stopPropagation();
      if (!selection.selected.has(entry.path) || event.shiftKey || event.ctrlKey || event.metaKey) {
        selection.click(entry.path, event);
      }
      contentRef.current?.focus({ preventScroll: true });
    },
    onItemOpen: open,
    onItemContextMenu: (entry, event) => openContextMenu(event, itemMenu(entry)),
    onRenameCommit: (entry, name) => {
      setRenaming(null);
      void renameItem(entry.path, name).then((renamed) => {
        if (renamed) selection.set([renamed], renamed);
      });
    },
    onRenameCancel: () => setRenaming(null),
    onItemDragStart: (entry, event) => {
      const paths = targets(entry);
      event.dataTransfer.setData(PATHS_MIME, JSON.stringify(paths));
      event.dataTransfer.setData('text/plain', paths.join('\n'));
      event.dataTransfer.effectAllowed = 'copyMove';
    },
    onItemDragOver: (entry, event) => {
      const folder = entry.type === 'directory' || entry.targetType === 'directory';
      if (!folder || !canAccept(event) || selection.selected.has(entry.path)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = event.altKey || event.ctrlKey ? 'copy' : 'move';
      setDropTarget(entry.path);
    },
    onItemDragLeave: () => setDropTarget(null),
    onItemDrop: (entry, event) => {
      if (entry.type !== 'directory' && entry.targetType !== 'directory') return;
      event.stopPropagation();
      void dropInto(event, entry.path);
    },
  };

  /* --------------------------------------------------------- keyboard */

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (renaming) return;
    // Keys typed into fields (search, rename) are theirs; buttons in the
    // sidebar and toolbar keep Enter and Space but let shortcuts through.
    const target = event.target as HTMLElement;
    if (target.isContentEditable || target.closest('input, textarea, select')) return;
    if (target.closest('button') && (event.key === 'Enter' || event.key === ' ')) return;
    // Alt is Nimbus' primary modifier; Ctrl and ⌘ work too. Codes rather than
    // keys, because Alt changes the typed character on some layouts.
    const mod = event.altKey || event.ctrlKey || event.metaKey;
    const code = event.code;
    const current = selection.anchor ? order.indexOf(selection.anchor) : -1;
    const columns =
      view === 'grid' ? Math.max(1, Math.floor((contentRef.current?.clientWidth ?? 600) / 104)) : 1;
    const move = (delta: number) => {
      const next =
        order[Math.min(order.length - 1, Math.max(0, current === -1 ? 0 : current + delta))];
      if (next) {
        if (event.shiftKey)
          selection.click(next, { shiftKey: true, ctrlKey: false, metaKey: false });
        else selection.set([next], next);
        contentRef.current
          ?.querySelector(`[data-path="${CSS.escape(next)}"]`)
          ?.scrollIntoView({ block: 'nearest' });
      }
      event.preventDefault();
    };
    const first = selectedEntries[0];
    if (event.key === 'ArrowDown' && mod && first) open(first);
    else if (event.key === 'ArrowUp' && mod) navigate(dirname(path));
    else if (mod && code === 'BracketLeft') goBack();
    else if (mod && code === 'BracketRight') goForward();
    else if (mod && event.shiftKey && code === 'KeyN') {
      event.preventDefault();
      void createFolder();
    } else if (mod && code === 'KeyI' && first) {
      event.preventDefault();
      setInfo(first);
    } else if (event.key === 'ArrowDown') move(columns);
    else if (event.key === 'ArrowUp') move(-columns);
    else if (event.key === 'ArrowRight' && view === 'grid') move(1);
    else if (event.key === 'ArrowLeft' && view === 'grid') move(-1);
    else if (event.key === 'Enter' && first) {
      event.preventDefault();
      open(first);
    } else if (event.key === 'F2' && first) setRenaming(first.path);
    else if (event.key === ' ' && first) {
      event.preventDefault();
      setPreview((p) => (p ? null : first));
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selection.selected.size) {
      event.preventDefault();
      void remove([...selection.selected]);
    } else if (mod && code === 'KeyA') {
      event.preventDefault();
      selection.all();
    } else if (mod && code === 'KeyC' && selection.selected.size) {
      event.preventDefault();
      clipboard.set([...selection.selected], 'copy');
    } else if (mod && code === 'KeyX' && selection.selected.size) {
      event.preventDefault();
      clipboard.set([...selection.selected], 'cut');
    } else if (mod && code === 'KeyV') {
      event.preventDefault();
      void paste();
    } else if (event.key === 'Escape') {
      selection.clear();
    }
  };

  /* ------------------------------------------------ marquee selection */

  const onBackgroundPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (
      event.button !== 0 ||
      (event.target !== event.currentTarget.firstElementChild &&
        event.target !== event.currentTarget)
    )
      return;
    const container = contentRef.current;
    if (!container) return;
    container.focus({ preventScroll: true });
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    const initial = additive ? new Set(selection.selected) : new Set<string>();
    if (!additive) selection.clear();
    const origin = container.getBoundingClientRect();
    const start = {
      x: event.clientX - origin.left + container.scrollLeft,
      y: event.clientY - origin.top + container.scrollTop,
    };
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);

    const onMove = (e: PointerEvent) => {
      const x = e.clientX - origin.left + container.scrollLeft;
      const y = e.clientY - origin.top + container.scrollTop;
      const rect = {
        x: Math.min(start.x, x),
        y: Math.min(start.y, y),
        width: Math.abs(x - start.x),
        height: Math.abs(y - start.y),
      };
      setMarquee(rect);
      const hits = new Set(initial);
      container.querySelectorAll<HTMLElement>('[data-path]').forEach((item) => {
        const r = item.getBoundingClientRect();
        const ix = r.left - origin.left + container.scrollLeft;
        const iy = r.top - origin.top + container.scrollTop;
        if (
          ix < rect.x + rect.width &&
          ix + r.width > rect.x &&
          iy < rect.y + rect.height &&
          iy + r.height > rect.y
        ) {
          const itemPath = item.dataset.path;
          if (itemPath) hits.add(itemPath);
        }
      });
      selection.set(hits);
    };
    const onUp = () => {
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      setMarquee(null);
    };
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
  };

  /* ---------------------------------------------------------- render */

  const statusText = `${entries.length} item${entries.length === 1 ? '' : 's'}${
    selection.selected.size ? `, ${selection.selected.size} selected` : ''
  }`;

  return (
    <div className={styles.files} onKeyDown={onKeyDown}>
      <Sidebar
        onDragStart={window.startDrag}
        home={home}
        current={path}
        onNavigate={navigate}
        canDrop={canAccept}
        onDrop={(event, dir) => void dropInto(event, dir)}
      />
      <div className={styles.main}>
        <Toolbar
          title={title}
          onDragStart={window.startDrag}
          onDoubleClick={window.toggleMaximize}
          canGoBack={history.index > 0}
          canGoForward={history.index < history.stack.length - 1}
          onBack={goBack}
          onForward={goForward}
          view={view}
          onViewChange={setView}
          onNewFolder={() => void createFolder()}
          query={query}
          onQueryChange={(q) => {
            setQuery(q);
            if (!q) setSearchResults(null);
          }}
        />
        <div
          ref={contentRef}
          className={styles.content}
          tabIndex={0}
          data-drop-target={dropTarget === path || undefined}
          onPointerDown={onBackgroundPointerDown}
          onContextMenu={(event) => openContextMenu(event, backgroundMenu())}
          onDragOver={(event) => {
            if (!canAccept(event) || query) return;
            event.preventDefault();
            event.dataTransfer.dropEffect =
              event.dataTransfer.types.includes('Files') || event.altKey ? 'copy' : 'move';
            setDropTarget(path);
          }}
          onDragLeave={(event) => {
            if (event.currentTarget === event.target) setDropTarget(null);
          }}
          onDrop={(event) => void dropInto(event, path)}
        >
          {directory.error && !query ? (
            <div className={styles.message}>{directory.error}</div>
          ) : view === 'grid' ? (
            <GridView entries={entries} handlers={handlers} />
          ) : (
            <ListView
              entries={entries}
              handlers={handlers}
              sort={sort}
              onSort={(key: SortKey) =>
                setSort((s) => ({
                  key,
                  direction: s.key === key ? (s.direction === 1 ? -1 : 1) : 1,
                }))
              }
            />
          )}
          {entries.length === 0 && !directory.loading && !directory.error && (
            <div className={styles.message}>
              {query ? 'No Results' : inTrash ? 'The Trash is empty' : 'This folder is empty'}
            </div>
          )}
          {marquee && (
            <div
              className={styles.marquee}
              style={{
                left: marquee.x,
                top: marquee.y,
                width: marquee.width,
                height: marquee.height,
              }}
            />
          )}
        </div>
        <footer className={styles.status}>
          <span className={styles.statusPath}>{displayPath(path, home)}</span>
          <span>
            {statusText}
            {selectedEntries.length === 1 && selectedEntries[0]?.type === 'file'
              ? ` — ${formatBytes(selectedEntries[0].size)}`
              : ''}
          </span>
        </footer>
      </div>
      <input
        ref={uploadRef}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          void upload(event.target.files);
          event.target.value = '';
        }}
      />
      <AnimatePresence>
        {preview && (
          <QuickLook
            entry={preview}
            home={home}
            onClose={() => {
              setPreview(null);
              contentRef.current?.focus();
            }}
            onOpen={() => {
              setPreview(null);
              open(preview);
            }}
          />
        )}
        {info && <GetInfo entry={info} home={home} onClose={() => setInfo(null)} />}
      </AnimatePresence>
    </div>
  );
}
