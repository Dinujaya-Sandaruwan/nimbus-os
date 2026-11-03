import {
  ChevronRight,
  Copy,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Link2,
  PanelTop,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';

import { useLatest } from '@/hooks/useLatest';
import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { PreviewContext, previewHandlers } from '../../shared/preview';
import { fileName, folderOf, isNote, noteTitle } from '../../shared/resolve';
import type { IndexSnapshot, VaultFile, VaultNavigator } from '../../shared/types';
import { Spinner } from '../../shared/ui';

import styles from './FileTree.module.css';
import { ancestors, buildTree, canDropInto, type FolderContents, type TreeSort } from './model';

export interface TreeActions {
  newNote(folder: string): Promise<void>;
  newFolder(parent: string): Promise<void>;
  /** Says what's wrong with the name, if it's one that can't be had. */
  rename(rel: string, name: string, isFolder: boolean): Promise<string | null>;
  /** Moves into another folder; '' is the vault's root. */
  move(rel: string, folder: string, isFolder: boolean): Promise<void>;
  trash(rel: string, isFolder: boolean): Promise<void>;
  /** Makes a copy beside the original, and opens it. */
  duplicate(rel: string): Promise<void>;
  /** Shows the file or folder in the Files app. */
  reveal(rel: string): void;
}

interface FileTreeProps {
  snapshot: IndexSnapshot;
  activeRel: string | null;
  nav: VaultNavigator;
  actions: TreeActions;
  expanded: ReadonlySet<string>;
  onExpandedChange: (next: ReadonlySet<string>) => void;
  /** A file or folder to scroll to and point out, once its row is showing. */
  reveal?: string | null;
  onRevealed?: () => void;
  sort?: TreeSort;
}

const INDENT = 12;
const ROW_START = 4;
/** The width of the chevron, which a file's name lines up past. */
const CHEVRON = 16;

/** Only says the whole name in a tooltip when the row has had to cut it short. */
function titleIfCut(event: PointerEvent<HTMLElement>, rel: string) {
  const name = event.currentTarget.querySelector('[data-name]');
  event.currentTarget.title = name && name.scrollWidth > name.clientWidth ? rel : '';
}

/**
 * Only with Cmd or Ctrl held, like Obsidian: the pointer rests on rows all the time on its
 * way to clicking them, and a popover covering the note each time was a nag whatever the
 * delay. Holding the key is asking, so it comes quickly.
 */
const ROW_PREVIEW = { delay: 150, side: 'beside', withKey: true } as const;

/** How long something has to rest over a closed folder for it to open. */
const SPRING_OPEN_MS = 600;

/** The folder a pointer over this element means: a folder's row, or the folder a file's in. */
function folderUnder(target: EventTarget): string {
  const row = (target as HTMLElement).closest<HTMLElement>('[data-rel]');
  const rel = row?.dataset.rel;
  if (rel === undefined) return '';
  return row?.hasAttribute('aria-expanded') ? rel : folderOf(rel);
}

export function FileTree({
  snapshot,
  activeRel,
  nav,
  actions,
  expanded,
  onExpandedChange,
  reveal = null,
  onRevealed,
  sort = 'name-asc',
}: FileTreeProps) {
  const { folders, files, filesVersion } = snapshot;
  const previews = useContext(PreviewContext);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the maps change in place; the version says when
  const tree = useMemo(() => buildTree(folders, files, sort), [folders, files, filesVersion, sort]);
  const [renaming, setRenaming] = useState<string | null>(null);
  // A name that couldn't be had, kept in the field with the reason beside it.
  const [refused, setRefused] = useState<{ name: string; problem: string } | null>(null);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const activeRow = useRef<HTMLButtonElement>(null);

  // Showing a note opens the tree down to it.
  const latestExpanded = useLatest(expanded);
  const latestChange = useLatest(onExpandedChange);
  useEffect(() => {
    if (!activeRel) return;
    const needed = ancestors(activeRel).filter((rel) => !latestExpanded.current.has(rel));
    if (needed.length) latestChange.current(new Set([...latestExpanded.current, ...needed]));
  }, [activeRel, latestExpanded, latestChange]);

  // Scrolls only when a different note comes to the front. The row may not exist
  // until its folders have opened, so the wish waits for that, but opening or
  // closing some other folder must leave the tree where the person put it.
  const revealWanted = useRef(false);
  useEffect(() => {
    revealWanted.current = activeRel !== null;
  }, [activeRel]);
  useEffect(() => {
    if (!revealWanted.current || !activeRow.current) return;
    revealWanted.current = false;
    activeRow.current.scrollIntoView({ block: 'nearest' });
  }, [activeRel, expanded, filesVersion]);

  // Asked to show something: scroll to its row and flash it so the eye lands there.
  const treeRoot = useRef<HTMLDivElement>(null);
  const [flashing, setFlashing] = useState<string | null>(null);
  const latestRevealed = useLatest(onRevealed);
  useEffect(() => {
    if (reveal === null) return;
    const row = treeRoot.current?.querySelector(`[data-rel="${CSS.escape(reveal)}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'nearest' });
    setFlashing(reveal);
    latestRevealed.current?.();
  }, [reveal, expanded, filesVersion, latestRevealed]);

  /* ------------------------------------------------- dragging between folders */

  const [dragging, setDragging] = useState<string | null>(null);
  const [dropInto, setDropInto] = useState<string | null>(null);

  useEffect(() => {
    if (!dropInto || latestExpanded.current.has(dropInto)) return;
    const timer = setTimeout(() => {
      latestChange.current(new Set([...latestExpanded.current, dropInto]));
    }, SPRING_OPEN_MS);
    return () => clearTimeout(timer);
  }, [dropInto, latestExpanded, latestChange]);

  const dragRow = (rel: string) => ({
    draggable: true,
    onDragStart: (event: DragEvent<HTMLElement>) => {
      previews?.cancel();
      setDragging(rel);
      event.dataTransfer.effectAllowed = 'all';
      // Dropped on a note being edited, it becomes a link, as in Obsidian.
      event.dataTransfer.setData(
        'text/plain',
        isNote(rel)
          ? `[[${noteTitle(rel)}]]`
          : snapshot.folders.has(rel)
            ? rel
            : `![[${fileName(rel)}]]`,
      );
    },
    onDragEnd: () => {
      setDragging(null);
      setDropInto(null);
    },
  });

  const onDragOver = (event: DragEvent<HTMLElement>) => {
    // Only what's being dragged from this tree: files from elsewhere mean something else.
    if (dragging === null) return;
    const folder = folderUnder(event.target);
    if (!canDropInto(dragging, folder)) {
      setDropInto(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropInto(folder);
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    const rel = dragging;
    setDragging(null);
    setDropInto(null);
    if (rel === null) return;
    const folder = folderUnder(event.target);
    if (!canDropInto(rel, folder)) return;
    withBusy(rel, () => actions.move(rel, folder, snapshot.folders.has(rel)));
  };

  const toggle = (rel: string) => {
    const next = new Set(expanded);
    if (!next.delete(rel)) next.add(rel);
    onExpandedChange(next);
  };

  /** Runs work on a row, spinning there until it's done; repeat attempts do nothing. */
  const withBusy = (rel: string, work: () => Promise<void>) => {
    if (busy.has(rel)) return;
    setBusy((known) => new Set(known).add(rel));
    void work().finally(() => {
      setBusy((known) => {
        const next = new Set(known);
        next.delete(rel);
        return next;
      });
    });
  };

  const menuFor = (event: MouseEvent, rel: string, isFolder: boolean) => {
    event.preventDefault();
    event.stopPropagation();
    const showInFiles: MenuEntry = {
      label: 'Show in Files',
      icon: <FolderOpen size={14} />,
      onSelect: () => actions.reveal(rel),
    };
    const entries: MenuEntry[] = [];
    if (isFolder) {
      entries.push(
        {
          label: 'New Note',
          icon: <FilePlus size={14} />,
          onSelect: () => withBusy(rel, () => actions.newNote(rel)),
        },
        {
          label: 'New Folder',
          icon: <FolderPlus size={14} />,
          onSelect: () => withBusy(rel, () => actions.newFolder(rel)),
        },
        { type: 'separator' },
      );
    } else {
      entries.push(
        {
          label: 'Open in New Tab',
          icon: <PanelTop size={14} />,
          onSelect: () => void nav.open(rel, { newTab: true }),
        },
        { type: 'separator' },
      );
    }
    if (!rel) {
      entries.push(showInFiles);
      openContextMenu(event, entries);
      return;
    }
    entries.push({
      label: 'Rename…',
      shortcut: 'F2',
      icon: <Pencil size={14} />,
      onSelect: () => setRenaming(rel),
    });
    if (!isFolder) {
      entries.push({
        label: 'Make a Copy',
        icon: <Copy size={14} />,
        onSelect: () => withBusy(rel, () => actions.duplicate(rel)),
      });
    }
    entries.push(
      {
        label: 'Copy Path',
        icon: <Link2 size={14} />,
        onSelect: () => void navigator.clipboard.writeText(rel),
      },
      showInFiles,
      { type: 'separator' },
      {
        label: 'Move to Trash',
        icon: <Trash2 size={14} />,
        danger: true,
        onSelect: () => withBusy(rel, () => actions.trash(rel, isFolder)),
      },
    );
    openContextMenu(event, entries);
  };

  const finishRename = (rel: string, name: string | null, isFolder: boolean) => {
    setRenaming(null);
    setRefused(null);
    if (name?.trim() && name.trim() !== displayName(rel)) {
      withBusy(rel, async () => {
        const problem = await actions.rename(rel, name, isFolder);
        if (problem) {
          setRefused({ name, problem });
          setRenaming(rel);
        }
      });
    }
  };

  const onRowKey = (event: KeyboardEvent, rel: string) => {
    if (event.key !== 'F2') return;
    event.preventDefault();
    setRenaming(rel);
  };

  const renderFile = (file: VaultFile, depth: number) => {
    const isActive = file.rel === activeRel;
    const isBusy = busy.has(file.rel);
    if (renaming === file.rel) {
      return (
        <RenameRow
          key={file.rel}
          depth={depth}
          initial={refused?.name ?? displayName(file.rel)}
          problem={refused?.problem ?? null}
          onDone={(name) => finishRename(file.rel, name, false)}
        />
      );
    }
    return (
      <button
        key={file.rel}
        ref={isActive ? activeRow : undefined}
        type="button"
        role="treeitem"
        aria-selected={isActive}
        aria-level={depth + 1}
        aria-label={file.isNote ? undefined : file.name}
        data-rel={file.rel}
        {...dragRow(file.rel)}
        className={`${styles.row} ${isActive ? styles.active : ''} ${file.isNote ? '' : styles.attachment} ${flashing === file.rel ? styles.flash : ''} ${dragging === file.rel ? styles.lifted : ''}`}
        onAnimationEnd={() => setFlashing(null)}
        style={{ paddingLeft: ROW_START + depth * INDENT + CHEVRON }}
        onPointerEnter={(event) => titleIfCut(event, file.rel)}
        {...previewHandlers(previews, file.rel, ROW_PREVIEW)}
        onClick={(event) => void nav.open(file.rel, { newTab: event.metaKey || event.ctrlKey })}
        onKeyDown={(event) => onRowKey(event, file.rel)}
        onContextMenu={(event) => menuFor(event, file.rel, false)}
      >
        {isBusy && (
          <span
            className={styles.rowBusy}
            style={{ left: ROW_START + depth * INDENT }}
            role="status"
            aria-label="Working"
          >
            <Spinner size={11} />
          </span>
        )}
        <span className={styles.name} data-name>
          {file.isNote ? noteTitle(file.rel) : stem(file.name)}
        </span>
        {!file.isNote && extensionOf(file.name) && (
          <span className={styles.extension}>{extensionOf(file.name)}</span>
        )}
      </button>
    );
  };

  const renderFolder = (contents: FolderContents | undefined, depth: number) => (
    <>
      {contents?.folders.map((folder) => {
        const open = expanded.has(folder.rel);
        const isBusy = busy.has(folder.rel);
        return (
          <div
            key={folder.rel}
            role="none"
            className={dropInto === folder.rel ? styles.dropInto : undefined}
          >
            {renaming === folder.rel ? (
              <RenameRow
                depth={depth}
                initial={refused?.name ?? folder.name}
                problem={refused?.problem ?? null}
                onDone={(name) => finishRename(folder.rel, name, true)}
              />
            ) : (
              <button
                type="button"
                role="treeitem"
                aria-expanded={open}
                aria-level={depth + 1}
                data-rel={folder.rel}
                {...dragRow(folder.rel)}
                className={`${styles.row} ${styles.folder} ${flashing === folder.rel ? styles.flash : ''} ${dragging === folder.rel ? styles.lifted : ''}`}
                onAnimationEnd={() => setFlashing(null)}
                style={{ paddingLeft: ROW_START + depth * INDENT }}
                onPointerEnter={(event) => titleIfCut(event, folder.rel)}
                onClick={() => toggle(folder.rel)}
                onKeyDown={(event) => onRowKey(event, folder.rel)}
                onContextMenu={(event) => menuFor(event, folder.rel, true)}
              >
                <span className={`${styles.chevron} ${open ? styles.open : ''}`}>
                  {isBusy ? <Spinner size={11} /> : <ChevronRight size={12} />}
                </span>
                <span className={styles.name} data-name>
                  {folder.name}
                </span>
              </button>
            )}
            {open && (
              <div
                role="group"
                className={styles.group}
                style={
                  { '--guide': `${ROW_START + depth * INDENT + CHEVRON / 2}px` } as CSSProperties
                }
              >
                {renderFolder(tree.get(folder.rel), depth + 1)}
              </div>
            )}
          </div>
        );
      })}
      {contents?.files.map((file) => renderFile(file, depth))}
    </>
  );

  if (snapshot.status === 'checking' || (snapshot.status === 'crawling' && !files.size)) {
    return (
      <div className={styles.placeholder}>
        <Spinner />
        <span>Reading folders…</span>
      </div>
    );
  }
  const root = tree.get('');
  const empty = !root?.folders.length && !root?.files.length;

  return (
    <div
      ref={treeRoot}
      className={`${styles.tree} ${dropInto === '' ? styles.dropRoot : ''}`}
      role="tree"
      aria-label="Files"
      onDragOver={onDragOver}
      onDragLeave={(event) => {
        // Moving between rows also fires this; only leaving the tree altogether counts.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropInto(null);
      }}
      onDrop={onDrop}
      onContextMenu={(event) => menuFor(event, '', true)}
    >
      {renderFolder(root, 0)}
      {empty && <p className={styles.empty}>This vault has no notes yet.</p>}
    </div>
  );
}

/** Splits off an attachment's kind, which gets a small label of its own on the row. */
const extensionOf = (name: string) => /\.([^.]+)$/.exec(name)?.[1] ?? '';
const stem = (name: string) => name.replace(/\.[^.]+$/, '') || name;

function displayName(rel: string): string {
  const name = fileName(rel);
  return name.toLowerCase().endsWith('.md') ? name.slice(0, -3) : name;
}

function RenameRow({
  depth,
  initial,
  problem,
  onDone,
}: {
  depth: number;
  initial: string;
  problem: string | null;
  /** The name typed, or null if it was called off. */
  onDone: (name: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const finish = (name: string | null) => {
    if (finished.current) return;
    finished.current = true;
    onDone(name);
  };
  const start = ROW_START + depth * INDENT + CHEVRON - 5;
  return (
    <>
      <div className={styles.renameRow} style={{ paddingLeft: start }}>
        <input
          ref={input}
          className={styles.renameInput}
          defaultValue={initial}
          aria-label="New name"
          aria-invalid={problem !== null}
          // Refused and left as it was: leaving means giving up on it, not trying again.
          onBlur={(event) =>
            finish(problem && event.target.value === initial ? null : event.target.value)
          }
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') finish(event.currentTarget.value);
            if (event.key === 'Escape') finish(null);
          }}
        />
      </div>
      {problem && (
        <p className={styles.renameProblem} style={{ marginLeft: start }} role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
