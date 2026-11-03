import { AnimatePresence } from 'framer-motion';
import {
  ClipboardPaste,
  CodeXml,
  Copy,
  ExternalLink,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  LayoutGrid,
  Pencil,
  Scissors,
  SquareTerminal,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { GetInfo } from '@/apps/files/GetInfo';
import { QuickLook } from '@/apps/files/QuickLook';
import { RenameField } from '@/apps/files/RenameField';
import { sortEntries } from '@/apps/files/sort';
import { useSelection } from '@/apps/files/useSelection';
import { useThumbnails } from '@/apps/files/useThumbnails';
import { getApp } from '@/apps/registry';
import { FileIcon } from '@/icons/files/FileIcon';
import { useDesktopIconsStore } from '@/stores/desktop-icons';
import { useFileClipboard } from '@/stores/file-clipboard';
import { useWorkArea } from '@/stores/layout';
import { useSessionStore } from '@/stores/session';
import { prefetchFolders, useDirectory, type FileEntry } from '@/system/fs';
import { carriesFiles, draggedPaths, dropInto, setDraggedPaths } from '@/system/fs/dnd';
import {
  duplicate,
  newFolder,
  newTextFile,
  renameItem,
  transfer,
  trash,
} from '@/system/fs/operations';
import { basename, dirname, join } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';
import { appsFor, openInCode, openPath, openWith } from '@/system/open';

import { openContextMenu } from '../menu/context-menu';
import type { MenuEntry } from '../menu/types';

import styles from './DesktopIcons.module.css';
import {
  arrange,
  cellAt,
  cellOrigin,
  CELL_HEIGHT,
  CELL_WIDTH,
  gridSize,
  pinLayout,
  shiftCells,
  type Cell,
} from './icon-grid';

interface Point {
  x: number;
  y: number;
}

const isFolder = (entry: FileEntry) =>
  entry.type === 'directory' || (entry.type === 'symlink' && entry.targetType === 'directory');

/**
 * Items in ~/Desktop, laid out on the wallpaper. This layer is also the
 * desktop surface itself: it takes clicks, drops and the desktop menu.
 */
export function DesktopIcons() {
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;
  const dir = join(home, 'Desktop');
  const directory = useDirectory(dir);
  // Files opens at home, so it may as well be read by then, and what's in it.
  useEffect(() => prefetchFolders([home], 1), [home]);
  const entries = useMemo(
    () =>
      sortEntries(
        directory.entries.filter((entry) => !entry.name.startsWith('.')),
        { key: 'name', direction: 1 },
      ),
    [directory.entries],
  );

  const area = useWorkArea();
  const size = useMemo(() => gridSize(area), [area]);
  const remembered = useDesktopIconsStore((s) => s.cells);
  const cells = useMemo(
    () =>
      arrange(
        entries.map((e) => e.name),
        remembered,
        size,
      ),
    [entries, remembered, size],
  );

  /** Remembers where `moved` icons were dropped, leaving the others put. */
  const place = (moved: Map<string, Cell>) => {
    useDesktopIconsStore.getState().setCells(pinLayout(cells, moved));
  };

  const order = useMemo(() => entries.map((e) => e.path), [entries]);
  const selection = useSelection(order);
  const thumbnails = useThumbnails(entries);
  const clipboard = useFileClipboard();
  const cutPaths = new Set(clipboard.mode === 'cut' ? clipboard.paths : []);

  const [renaming, setRenaming] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null,
  );
  const [preview, setPreview] = useState<FileEntry | null>(null);
  const [info, setInfo] = useState<FileEntry | null>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  /** Where inside an icon the pointer grabbed it, for placing it on drop. */
  const grab = useRef<{ name: string; offset: Point } | null>(null);

  const selected = entries.filter((e) => selection.selected.has(e.path));
  const targets = (entry?: FileEntry) =>
    entry && !selection.selected.has(entry.path) ? [entry.path] : [...selection.selected];

  /** Puts newly arrived items in the cells from `cell` downwards. */
  const placeAt = (paths: string[], cell: Cell) => {
    const placed = new Map<string, Cell>();
    paths.forEach((path, i) => {
      const index = cell.col * size.rows + cell.row + i;
      placed.set(basename(path), {
        col: Math.min(size.cols - 1, Math.floor(index / size.rows)),
        row: index % size.rows,
      });
    });
    place(placed);
  };

  const open = (entry: FileEntry) => {
    if (isFolder(entry)) launchApp('files', { path: entry.path });
    else void openPath(entry.path);
  };

  const createFolderAt = async (cell: Cell | null) => {
    const created = await newFolder(dir);
    if (!created) return;
    if (cell) placeAt([created], cell);
    selection.set([created], created);
    setRenaming(created);
  };

  const paste = async (cell: Cell | null) => {
    if (!clipboard.paths.length) return;
    const done = await transfer(clipboard.paths, dir, clipboard.mode === 'cut' ? 'move' : 'copy');
    if (clipboard.mode === 'cut') clipboard.clear();
    if (cell) placeAt(done, cell);
    selection.set(done, done[0] ?? null);
  };

  const commitRename = (entry: FileEntry, name: string) => {
    setRenaming(null);
    void renameItem(entry.path, name).then((renamed) => {
      if (!renamed) return;
      useDesktopIconsStore.getState().rename(entry.name, basename(renamed));
      selection.set([renamed], renamed);
    });
  };

  /* ------------------------------------------------------------ menus */

  const itemMenu = (entry: FileEntry): MenuEntry[] => {
    const paths = targets(entry);
    const single = paths.length === 1;
    const openWithApps = appsFor(entry);
    return [
      { label: 'Open', icon: <FolderOpen size={14} />, onSelect: () => open(entry) },
      ...(single && openWithApps.length > 1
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
      { label: 'Move to Trash', icon: <Trash2 size={14} />, onSelect: () => void trash(paths) },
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
      { type: 'separator' },
      {
        label: 'Show in Files',
        onSelect: () => launchApp('files', { path: dirname(entry.path) }),
      },
      ...(single
        ? [
            {
              label: 'Open in Code',
              icon: <CodeXml size={14} />,
              onSelect: () => openInCode(entry.path),
            },
          ]
        : []),
    ];
  };

  const backgroundMenu = (point: Point): MenuEntry[] => {
    const cell = cellAt(point, area, size);
    return [
      {
        label: 'New Folder',
        icon: <FolderPlus size={14} />,
        onSelect: () => void createFolderAt(cell),
      },
      {
        label: 'New Text File',
        icon: <FilePlus size={14} />,
        onSelect: () =>
          void newTextFile(dir).then((created) => {
            if (!created) return;
            placeAt([created], cell);
            selection.set([created], created);
            setRenaming(created);
          }),
      },
      {
        label: 'Paste',
        icon: <ClipboardPaste size={14} />,
        disabled: clipboard.paths.length === 0,
        onSelect: () => void paste(cell),
      },
      { type: 'separator' },
      {
        label: 'Clean Up',
        icon: <LayoutGrid size={14} />,
        onSelect: () => useDesktopIconsStore.getState().cleanUp(),
      },
      { label: 'Open Desktop in Files', onSelect: () => launchApp('files', { path: dir }) },
      {
        label: 'New Terminal Window',
        icon: <SquareTerminal size={14} />,
        onSelect: () => launchApp('terminal', { path: dir }),
      },
      { type: 'separator' },
      {
        label: 'Change Wallpaper…',
        icon: <ImageIcon size={14} />,
        disabled: !getApp('settings'),
        onSelect: () => launchApp('settings', { pane: 'wallpaper' }),
      },
    ];
  };

  /* ---------------------------------------------------- drag and drop */

  const onSurfaceDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    setDropTarget(null);
    const offset = grab.current?.offset ?? { x: CELL_WIDTH / 2, y: CELL_HEIGHT / 3 };
    const cell = cellAt(
      { x: event.clientX - offset.x + CELL_WIDTH / 2, y: event.clientY - offset.y + 10 },
      area,
      size,
    );
    const paths = draggedPaths(event.dataTransfer);
    const copy = event.altKey || event.ctrlKey;

    // Icons dragged around the desktop just move, keeping their spacing.
    if (paths && !copy && paths.every((p) => dirname(p) === dir)) {
      const anchor = grab.current?.name ?? basename(paths[0] ?? '');
      const from = cells.get(anchor);
      grab.current = null;
      if (!from) return;
      const group = new Map<string, Cell>();
      for (const path of paths) {
        const current = cells.get(basename(path));
        if (current) group.set(basename(path), current);
      }
      place(shiftCells(group, { col: cell.col - from.col, row: cell.row - from.row }, size));
      return;
    }

    grab.current = null;
    const done = await dropInto(event.dataTransfer, dir, copy);
    placeAt(done, cell);
    selection.set(done, done[0] ?? null);
  };

  /* ---------------------------------------------------------- keyboard */

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (renaming || (event.target as HTMLElement).closest('input, textarea')) return;
    const mod = event.altKey || event.ctrlKey || event.metaKey;
    const first = selected[0];
    if (event.key === 'Enter' && first) open(first);
    else if (event.key === 'F2' && first) setRenaming(first.path);
    else if (event.key === ' ' && first) {
      event.preventDefault();
      setPreview((p) => (p ? null : first));
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected.length) {
      event.preventDefault();
      void trash(selected.map((e) => e.path));
    } else if (mod && event.code === 'KeyA') {
      event.preventDefault();
      selection.all();
    } else if (mod && event.code === 'KeyC' && selected.length) {
      event.preventDefault();
      clipboard.set(
        selected.map((e) => e.path),
        'copy',
      );
    } else if (mod && event.code === 'KeyX' && selected.length) {
      event.preventDefault();
      clipboard.set(
        selected.map((e) => e.path),
        'cut',
      );
    } else if (mod && event.code === 'KeyV') {
      event.preventDefault();
      void paste(null);
    } else if (event.key === 'Escape') {
      selection.clear();
    }
  };

  /* ------------------------------------------------- marquee selection */

  const onSurfacePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    event.currentTarget.focus({ preventScroll: true });
    if (event.button !== 0) return;
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    const initial = additive ? new Set(selection.selected) : new Set<string>();
    if (!additive) selection.clear();
    const start = { x: event.clientX, y: event.clientY };
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);

    const onMove = (e: PointerEvent) => {
      const rect = {
        x: Math.min(start.x, e.clientX),
        y: Math.min(start.y, e.clientY),
        w: Math.abs(e.clientX - start.x),
        h: Math.abs(e.clientY - start.y),
      };
      setMarquee(rect);
      const hits = new Set(initial);
      for (const entry of entries) {
        const cell = cells.get(entry.name);
        if (!cell) continue;
        const origin = cellOrigin(cell, area);
        // The visible part of an icon: the image and the first label line.
        const left = origin.x + 16;
        const top = origin.y + 4;
        if (
          left < rect.x + rect.w &&
          left + CELL_WIDTH - 32 > rect.x &&
          top < rect.y + rect.h &&
          top + CELL_HEIGHT - 20 > rect.y
        ) {
          hits.add(entry.path);
        }
      }
      selection.set(hits);
    };
    const onUp = () => {
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      setMarquee(null);
    };
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      ref={surfaceRef}
      className={styles.surface}
      tabIndex={-1}
      role="listbox"
      aria-label="Desktop"
      aria-multiselectable
      onPointerDown={onSurfacePointerDown}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => {
        if (event.target !== event.currentTarget) return;
        openContextMenu(event, backgroundMenu({ x: event.clientX, y: event.clientY }));
      }}
      onDragOver={(event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect =
          event.dataTransfer.types.includes('Files') || event.altKey ? 'copy' : 'move';
      }}
      onDrop={(event) => void onSurfaceDrop(event)}
    >
      {entries.map((entry) => {
        const cell = cells.get(entry.name);
        if (!cell) return null;
        const origin = cellOrigin(cell, area);
        const folder = isFolder(entry);
        return (
          <div
            key={entry.path}
            className={styles.icon}
            role="option"
            aria-selected={selection.selected.has(entry.path)}
            aria-label={entry.name}
            data-path={entry.path}
            data-selected={selection.selected.has(entry.path) || undefined}
            data-drop-target={dropTarget === entry.path || undefined}
            data-cut={cutPaths.has(entry.path) || undefined}
            style={{
              width: CELL_WIDTH,
              height: CELL_HEIGHT,
              transform: `translate(${origin.x}px, ${origin.y}px)`,
            }}
            draggable={renaming !== entry.path}
            onPointerDown={(event) => {
              if (event.button === 2 && selection.selected.has(entry.path)) return;
              if (event.button !== 0 && event.button !== 2) return;
              event.stopPropagation();
              surfaceRef.current?.focus({ preventScroll: true });
              if (
                !selection.selected.has(entry.path) ||
                event.shiftKey ||
                event.ctrlKey ||
                event.metaKey
              ) {
                selection.click(entry.path, event);
              }
            }}
            onDoubleClick={() => open(entry)}
            onContextMenu={(event) => {
              event.stopPropagation();
              openContextMenu(event, itemMenu(entry));
            }}
            onDragStart={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              grab.current = {
                name: entry.name,
                offset: { x: event.clientX - rect.left, y: event.clientY - rect.top },
              };
              setDraggedPaths(event.dataTransfer, targets(entry));
            }}
            onDragEnd={() => {
              grab.current = null;
            }}
            onDragOver={(event) => {
              if (!folder || !carriesFiles(event.dataTransfer)) return;
              if (selection.selected.has(entry.path)) return;
              event.preventDefault();
              event.stopPropagation();
              event.dataTransfer.dropEffect = event.altKey || event.ctrlKey ? 'copy' : 'move';
              setDropTarget(entry.path);
            }}
            onDragLeave={() => setDropTarget(null)}
            onDrop={(event) => {
              if (!folder) return;
              event.preventDefault();
              event.stopPropagation();
              setDropTarget(null);
              grab.current = null;
              void dropInto(event.dataTransfer, entry.path, event.altKey || event.ctrlKey);
            }}
          >
            <div className={styles.image}>
              <FileIcon
                entry={entry}
                size={56}
                home={home}
                thumbnail={thumbnails.get(entry.path)}
              />
            </div>
            {renaming === entry.path ? (
              <RenameField
                name={entry.name}
                multiline
                onCommit={(name) => commitRename(entry, name)}
                onCancel={() => setRenaming(null)}
              />
            ) : (
              <span className={styles.label}>{entry.name}</span>
            )}
          </div>
        );
      })}
      {marquee && (
        <div
          className={styles.marquee}
          style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
        />
      )}
      {createPortal(
        <div className={styles.overlay} data-active={preview || info ? true : undefined}>
          <AnimatePresence>
            {preview && (
              <QuickLook
                entry={preview}
                home={home}
                onClose={() => {
                  setPreview(null);
                  surfaceRef.current?.focus({ preventScroll: true });
                }}
                onOpen={() => {
                  setPreview(null);
                  open(preview);
                }}
              />
            )}
            {info && <GetInfo entry={info} home={home} onClose={() => setInfo(null)} />}
          </AnimatePresence>
        </div>,
        document.body,
      )}
    </div>
  );
}
