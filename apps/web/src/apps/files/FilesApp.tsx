import { AnimatePresence } from 'framer-motion';
import {
  BookMarked,
  ClipboardPaste,
  CodeXml,
  Copy,
  Download,
  ExternalLink,
  FilePlus,
  FolderOpen,
  FolderSearch,
  FolderPlus,
  Lock,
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
import { foldersIn, fs, prefetchFolders, useDirectory, type FileEntry } from '@/system/fs';
import { carriesFiles, dropInto as dropFiles, setDraggedPaths } from '@/system/fs/dnd';
import {
  deletePermanently,
  download,
  duplicate,
  emptyTrash,
  importFiles,
  newFolder,
  newTextFile,
  renameItem,
  transfer,
  trash,
} from '@/system/fs/operations';
import { basename, dirname, displayPath } from '@/system/fs/paths';
import { restoreFromTrash, trashFilesDir } from '@/system/fs/trash';
import { launchApp } from '@/system/launch';
import {
  isLockedRoot,
  isShut,
  lockedRootOf,
  lockFolder,
  useLocks,
  whyProtected,
} from '@/system/locks';
import { appsFor, openInCode, openPath, openWith } from '@/system/open';
import { isVaultFolder, knownVault } from '@/system/vaults';

import styles from './Files.module.css';
import { FolderSkeleton } from './FolderSkeleton';
import { GetInfo } from './GetInfo';
import { whereIn } from './location';
import { LockedFolder } from './locks/LockedFolder';
import { QuickLook } from './QuickLook';
import { gridColumns } from './shelf';
import { filesMenuBar } from './menuBar';
import { Sidebar } from './Sidebar';
import { sortEntries, type SortKey, type SortOrder } from './sort';
import { Toolbar, type ViewMode } from './Toolbar';
import { useFolderHistory, useRestoreScroll } from './useFolderHistory';
import { useMarquee } from './useMarquee';
import { PathBar } from './pathbar/PathBar';
import { useSelection } from './useSelection';
import { useThumbnails } from './useThumbnails';
import { GridView, ListView, type ItemHandlers } from './views';

const isFolderEntry = (entry: FileEntry) =>
  entry.type === 'directory' || (entry.type === 'symlink' && entry.targetType === 'directory');

/** How many of a folder's subfolders to read ahead. */
const READ_AHEAD = 40;

export default function FilesApp({ args }: AppProps) {
  const window = useWindow();
  const home = fs.home();
  const start = typeof args?.path === 'string' ? args.path : home;
  const contentRef = useRef<HTMLDivElement>(null);
  const history = useFolderHistory(start, contentRef);
  const path = history.place?.path ?? home;
  const [view, setView] = useState<ViewMode>('grid');
  const [sort, setSort] = useState<SortOrder>({ key: 'name', direction: 1 });
  const [showHidden, setShowHidden] = useState(false);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FileEntry[] | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [editingPath, setEditingPath] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [preview, setPreview] = useState<FileEntry | null>(null);
  const [info, setInfo] = useState<FileEntry | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const clipboard = useFileClipboard();

  // A shut folder isn't even asked for its contents, and the password panel stands in for them.
  const unlocked = useLocks((locks) => locks.unlocked);
  const lockedRoot = lockedRootOf(path, home);
  const shut = lockedRoot !== null && !unlocked.has(lockedRoot);
  const directory = useDirectory(query || shut ? null : path);
  const inTrash = path === trashFilesDir(home);
  const searching = Boolean(query.trim()) && searchResults === null;
  // The Trash's folder only exists once something has been put there, and until then it's just empty.
  const unreadable = inTrash ? null : directory.error;
  // New things have no sensible place to go in any of these.
  const readOnly = shut || inTrash || Boolean(query) || Boolean(unreadable);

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

  // What's likely to be opened next is read ahead, so it's there when it's clicked.
  const listed = directory.loading ? null : directory.entries;
  useEffect(() => {
    if (listed) prefetchFolders(foldersIn(listed).slice(0, READ_AHEAD));
  }, [listed]);

  const order = useMemo(() => entries.map((e) => e.path), [entries]);
  const selection = useSelection(order);
  const { marquee, onBackgroundPointerDown } = useMarquee(contentRef, selection);
  const thumbnails = useThumbnails(entries);
  const selectedEntries = entries.filter((e) => selection.selected.has(e.path));

  const title = query
    ? `Searching “${query}”`
    : path === '/'
      ? 'Pepol Disk'
      : path === trashFilesDir(home)
        ? 'Trash'
        : basename(path) || '/';
  useEffect(() => {
    window.setTitle(title);
  }, [title, window]);

  /* ------------------------------------------------------ navigation */

  const go = history.go;
  const navigate = useCallback(
    (next: string) => {
      setQuery('');
      setSearchResults(null);
      go(next);
    },
    [go],
  );

  const goBack = () => history.stepBy(-1);
  const goForward = () => history.stepBy(1);

  useRestoreScroll(contentRef, history.place, shut || !directory.loading);

  // What a search finds is read from its top too, as is the folder it was searching.
  useEffect(() => {
    contentRef.current?.scrollTo(0, 0);
  }, [query]);

  // Clear the selection when the folder or the search changes, as what it held may not be shown.
  const clearSelection = selection.clear;
  useEffect(() => {
    clearSelection();
  }, [path, query, clearSelection]);

  // A file typed into the address bar or asked for by another app: go to its folder, then select it once it's listed.
  const setSelection = selection.set;
  const [revealing, setRevealing] = useState(typeof args?.select === 'string' ? args.select : null);
  useEffect(() => {
    if (!revealing || !order.includes(revealing)) return;
    setSelection([revealing], revealing);
    contentRef.current
      ?.querySelector(`[data-path="${CSS.escape(revealing)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
    queueMicrotask(() => setRevealing(null));
  }, [revealing, order, setSelection]);
  const reveal = (file: string) => {
    navigate(dirname(file));
    if (basename(file).startsWith('.')) setShowHidden(true);
    setRevealing(file);
  };

  const showOrOpen = (entry: FileEntry) => {
    if (isFolderEntry(entry)) navigate(entry.path);
    else void openPath(entry.path);
  };

  // Files goes into a vault as into any folder, so nothing waits on the answer, and Vault opens over it.
  const open = (entry: FileEntry) => {
    showOrOpen(entry);
    const { path: folder } = entry;
    if (!isFolderEntry(entry) || isShut(folder, home, unlocked)) return;
    if (folder.startsWith(`${trashFilesDir(home)}/`)) return;
    void isVaultFolder(folder).then((vault) => {
      if (vault) openWith('vault', folder);
    });
  };

  /* ------------------------------------------------------ operations */

  const targets = (entry?: FileEntry) =>
    entry && !selection.selected.has(entry.path) ? [entry.path] : [...selection.selected];

  const createFolder = async () => {
    if (readOnly) return;
    const created = await newFolder(path);
    if (created) {
      selection.set([created], created);
      setRenaming(created);
    }
  };

  const paste = async () => {
    if (readOnly || !clipboard.paths.length) return;
    const done = await transfer(clipboard.paths, path, clipboard.mode === 'cut' ? 'move' : 'copy');
    if (clipboard.mode === 'cut') clipboard.clear();
    selection.set(done, done[0] ?? null);
  };

  const remove = async (paths: string[]) => {
    if (!paths.length) return;
    if (inTrash) {
      if (!(await deletePermanently(paths, window.id))) return;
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
    const held = paths.some((p) => whyProtected(p, home) !== null);
    const closed = isShut(entry.path, home, unlocked);
    return [
      // This one stays in Files, which is how to look through a vault's files without Vault.
      { label: 'Open', icon: <FolderOpen size={14} />, onSelect: () => showOrOpen(entry) },
      ...(query && single
        ? [
            {
              label: 'Show in Folder',
              icon: <FolderSearch size={14} />,
              onSelect: () => reveal(entry.path),
            },
          ]
        : []),
      ...(single && !closed && knownVault(entry.path)
        ? [
            {
              label: 'Open in Vault',
              icon: <BookMarked size={14} />,
              onSelect: () => openWith('vault', entry.path),
            },
          ]
        : []),
      ...(openWithApps.length > 1 && single
        ? [
            {
              label: 'Open With',
              icon: <ExternalLink size={14} />,
              disabled: closed,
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
            { label: 'Delete Immediately…', danger: true, onSelect: () => void remove(paths) },
          ]
        : [
            {
              label: 'Move to Trash',
              icon: <Trash2 size={14} />,
              disabled: held,
              onSelect: () => void remove(paths),
            },
          ]),
      { type: 'separator' },
      ...(isLockedRoot(entry.path, home) && !closed
        ? [
            {
              label: 'Lock Folder',
              icon: <Lock size={14} />,
              onSelect: () => void lockFolder(entry.path),
            },
          ]
        : []),
      { label: 'Get Info', onSelect: () => setInfo(entry) },
      {
        label: 'Rename',
        icon: <Pencil size={14} />,
        disabled: !single || held,
        onSelect: () => setRenaming(entry.path),
      },
      {
        label: 'Duplicate',
        disabled: held,
        onSelect: () => void duplicate(paths).then((d) => selection.set(d)),
      },
      { type: 'separator' },
      {
        label: 'Copy',
        icon: <Copy size={14} />,
        disabled: held,
        onSelect: () => clipboard.set(paths, 'copy'),
      },
      {
        label: 'Cut',
        icon: <Scissors size={14} />,
        disabled: held,
        onSelect: () => clipboard.set(paths, 'cut'),
      },
      { label: 'Copy Path', onSelect: () => void navigator.clipboard.writeText(paths.join('\n')) },
      { type: 'separator' },
      {
        label: 'Download',
        icon: <Download size={14} />,
        disabled: !single || entry.type === 'directory' || held,
        onSelect: () => void download(entry.path),
      },
      {
        label: 'Open in Terminal',
        icon: <SquareTerminal size={14} />,
        disabled: closed,
        onSelect: () =>
          launchApp('terminal', {
            path: entry.type === 'directory' ? entry.path : dirname(entry.path),
          }),
      },
      ...(trashed || !single
        ? []
        : [
            {
              label: 'Open in Code',
              icon: <CodeXml size={14} />,
              disabled: closed,
              onSelect: () => openInCode(entry.path),
            },
          ]),
    ];
  };

  const backgroundMenu = (): MenuEntry[] => [
    ...(lockedRoot
      ? [
          {
            label: `Lock “${basename(lockedRoot)}”`,
            icon: <Lock size={14} />,
            onSelect: () => void lockFolder(lockedRoot),
          },
          { type: 'separator' as const },
        ]
      : []),
    {
      label: 'New Folder',
      icon: <FolderPlus size={14} />,
      disabled: readOnly,
      onSelect: () => void createFolder(),
    },
    {
      label: 'New Text File',
      icon: <FilePlus size={14} />,
      disabled: readOnly,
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
      disabled: readOnly,
      onSelect: () => uploadRef.current?.click(),
    },
    { type: 'separator' },
    {
      label: 'Paste',
      icon: <ClipboardPaste size={14} />,
      disabled: readOnly || clipboard.paths.length === 0,
      onSelect: () => void paste(),
    },
    { type: 'separator' },
    ...(inTrash
      ? [{ label: 'Empty Trash…', danger: true, onSelect: () => void emptyTrash(window.id) }]
      : []),
    {
      label: 'Open in Terminal',
      icon: <SquareTerminal size={14} />,
      onSelect: () => launchApp('terminal', { path }),
    },
    ...(inTrash
      ? []
      : [{ label: 'Open in Code', icon: <CodeXml size={14} />, onSelect: () => openInCode(path) }]),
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

  const chooseUpload = useCallback(() => uploadRef.current?.click(), []);
  const menus = useMemo<MenuBarMenu[]>(
    () => {
      // Only builds the entries; their handlers run when one is chosen.
      // eslint-disable-next-line react-hooks/refs
      return filesMenuBar({
        path,
        home,
        readOnly,
        inTrash,
        view,
        setView,
        showHidden,
        setShowHidden,
        selection,
        selectedEntries,
        clipboard,
        createFolder,
        upload: chooseUpload,
        open,
        setPreview,
        setInfo,
        setRenaming,
        paste,
        remove,
        goBack,
        goForward,
        goToFolder: () => setEditingPath(true),
        navigate,
      });
    },
    // The entries' handlers read the latest render's state; these are the
    // values that change what the menus show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, showHidden, path, home, selection.selected, clipboard.paths, inTrash, readOnly],
  );
  useAppMenus(window.id, menus);

  /* ---------------------------------------------------- drag and drop */

  const canAccept = (event: React.DragEvent) => carriesFiles(event.dataTransfer);

  // A drag can end anywhere: in another window, on the desktop, or with Esc.
  useEffect(() => {
    const clear = () => setDropTarget(null);
    document.addEventListener('dragend', clear);
    document.addEventListener('drop', clear);
    return () => {
      document.removeEventListener('dragend', clear);
      document.removeEventListener('drop', clear);
    };
  }, []);

  const dropInto = async (event: React.DragEvent, dir: string) => {
    event.preventDefault();
    setDropTarget(null);
    const done = await dropFiles(event.dataTransfer, dir, event.altKey || event.ctrlKey);
    if (dir === path && done.length) selection.set(done, done[0] ?? null);
  };

  const handlers: ItemHandlers = {
    selected: selection.selected,
    renaming,
    dropTarget,
    cutPaths: new Set(clipboard.mode === 'cut' ? clipboard.paths : []),
    thumbnails,
    home,
    whereOf: query
      ? (entry) => ({
          short: whereIn(entry.path, path),
          full: displayPath(dirname(entry.path), home),
        })
      : null,
    lockOf: (entry) =>
      isLockedRoot(entry.path, home) ? (unlocked.has(entry.path) ? 'unlocked' : 'locked') : null,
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
    onItemHover: (entry) => {
      if (entry.type === 'directory' && !isShut(entry.path, home, unlocked)) {
        prefetchFolders([entry.path]);
      }
    },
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
      if (paths.some((p) => whyProtected(p, home))) {
        event.preventDefault();
        return;
      }
      setDraggedPaths(event.dataTransfer, paths);
    },
    onItemDragOver: (entry, event) => {
      const folder = entry.type === 'directory' || entry.targetType === 'directory';
      if (!folder || !canAccept(event) || selection.selected.has(entry.path)) return;
      if (isShut(entry.path, home, unlocked)) return;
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
    if (event.key === 'Escape' && sidebarOpen) {
      setSidebarOpen(false);
      return;
    }
    if ((event.altKey || event.ctrlKey || event.metaKey) && event.code === 'KeyG') {
      event.preventDefault();
      setEditingPath(true);
      return;
    }
    // Keys typed into fields (search, rename) are theirs; buttons in the
    // sidebar and toolbar keep Enter and Space but let shortcuts through.
    const target = event.target as HTMLElement;
    if (target.isContentEditable || target.closest('input, textarea, select')) return;
    if (target.closest('button') && (event.key === 'Enter' || event.key === ' ')) return;
    // Alt is Pepol's primary modifier; Ctrl and ⌘ work too. Codes rather than
    // keys, because Alt changes the typed character on some layouts.
    const mod = event.altKey || event.ctrlKey || event.metaKey;
    const code = event.code;
    const current = selection.anchor ? order.indexOf(selection.anchor) : -1;
    const columns = view === 'grid' ? gridColumns(contentRef.current) : 1;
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
    } else if (event.key === 'F2' && first) {
      if (!whyProtected(first.path, home)) setRenaming(first.path);
    } else if (event.key === ' ' && first) {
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

  /* ---------------------------------------------------------- render */

  const statusText = shut
    ? 'Locked'
    : unreadable && !query
      ? 'Can’t be read'
      : directory.loading && !query
        ? 'Loading…'
        : `${entries.length} item${entries.length === 1 ? '' : 's'}${
            selectedEntries.length ? `, ${selectedEntries.length} selected` : ''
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
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className={styles.main}>
        <Toolbar
          title={title}
          onDragStart={window.startDrag}
          onDoubleClick={window.toggleMaximize}
          canGoBack={history.canGoBack}
          canGoForward={history.canGoForward}
          onBack={goBack}
          onForward={goForward}
          view={view}
          onViewChange={setView}
          onNewFolder={() => void createFolder()}
          readOnly={readOnly}
          query={query}
          onQueryChange={(q) => {
            setQuery(q);
            if (!q) setSearchResults(null);
          }}
          onToggleSidebar={() => setSidebarOpen((shown) => !shown)}
        />
        <div
          ref={contentRef}
          className={styles.content}
          tabIndex={0}
          data-drop-target={dropTarget === path || undefined}
          onPointerDown={shut ? undefined : onBackgroundPointerDown}
          onContextMenu={(event) => {
            if (shut) event.preventDefault();
            else openContextMenu(event, backgroundMenu());
          }}
          onDragOver={(event) => {
            if (shut || !canAccept(event) || query) return;
            event.preventDefault();
            event.dataTransfer.dropEffect =
              event.dataTransfer.types.includes('Files') || event.altKey ? 'copy' : 'move';
            setDropTarget(path);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null))
              setDropTarget(null);
          }}
          onDrop={(event) => void dropInto(event, path)}
        >
          {shut ? (
            <LockedFolder key={lockedRoot} root={lockedRoot} />
          ) : unreadable && !query ? (
            <div className={styles.message}>{unreadable}</div>
          ) : searching || (directory.loading && !query) ? (
            <FolderSkeleton
              view={view}
              note={searching ? 'Searching…' : 'Still loading this folder…'}
            />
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
          {entries.length === 0 &&
            !shut &&
            !searching &&
            (query || (!directory.loading && !unreadable)) && (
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
          <PathBar
            path={path}
            home={home}
            editing={editingPath}
            onEditingChange={(editing) => {
              setEditingPath(editing);
              if (editing) return;
              // A shut folder's keys belong to its password field.
              const pane = contentRef.current;
              const field = pane?.querySelector<HTMLElement>('input[type="password"]');
              (field ?? pane)?.focus({ preventScroll: true });
            }}
            onNavigate={navigate}
            onReveal={reveal}
            canDrop={canAccept}
            onDrop={(event, dir) => void dropInto(event, dir)}
          />
          <span className={styles.statusText}>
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
