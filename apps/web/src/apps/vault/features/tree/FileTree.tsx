import {
  ChevronRight,
  File,
  FilePlus,
  FileText,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';

import { useLatest } from '@/hooks/useLatest';
import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { fileName, folderOf, noteTitle } from '../../shared/resolve';
import type { IndexSnapshot, VaultFile, VaultNavigator } from '../../shared/types';
import { Spinner } from '../../shared/ui';

import styles from './FileTree.module.css';
import { ancestors, buildTree, type FolderContents } from './model';

export interface TreeActions {
  newNote(folder: string): Promise<void>;
  newFolder(parent: string): Promise<void>;
  rename(rel: string, name: string, isFolder: boolean): Promise<void>;
  trash(rel: string, isFolder: boolean): Promise<void>;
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
}

const INDENT = 14;

export function FileTree({
  snapshot,
  activeRel,
  nav,
  actions,
  expanded,
  onExpandedChange,
  reveal = null,
  onRevealed,
}: FileTreeProps) {
  const { folders, files, filesVersion } = snapshot;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the maps change in place; the version says when
  const tree = useMemo(() => buildTree(folders, files), [folders, files, filesVersion]);
  const [renaming, setRenaming] = useState<string | null>(null);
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
    const folder = isFolder ? rel : folderOf(rel);
    const entries: MenuEntry[] = [
      {
        label: 'New Note',
        icon: <FilePlus size={14} />,
        onSelect: () => withBusy(rel, () => actions.newNote(folder)),
      },
      {
        label: 'New Folder',
        icon: <FolderPlus size={14} />,
        onSelect: () => withBusy(rel, () => actions.newFolder(folder)),
      },
    ];
    if (rel) {
      entries.push(
        { type: 'separator' },
        {
          label: 'Rename…',
          icon: <Pencil size={14} />,
          onSelect: () => setRenaming(rel),
        },
        {
          label: 'Show in Files',
          icon: <FolderOpen size={14} />,
          onSelect: () => actions.reveal(rel),
        },
        { type: 'separator' },
        {
          label: 'Move to Trash',
          icon: <Trash2 size={14} />,
          danger: true,
          onSelect: () => withBusy(rel, () => actions.trash(rel, isFolder)),
        },
      );
    } else {
      entries.push(
        { type: 'separator' },
        {
          label: 'Show in Files',
          icon: <FolderOpen size={14} />,
          onSelect: () => actions.reveal(''),
        },
      );
    }
    openContextMenu(event, entries);
  };

  const finishRename = (rel: string, name: string, isFolder: boolean) => {
    setRenaming(null);
    if (name.trim() && name.trim() !== displayName(rel)) {
      withBusy(rel, () => actions.rename(rel, name, isFolder));
    }
  };

  const renderFile = (file: VaultFile, depth: number) => {
    const isActive = file.rel === activeRel;
    const isBusy = busy.has(file.rel);
    if (renaming === file.rel) {
      return (
        <RenameRow
          key={file.rel}
          depth={depth}
          initial={displayName(file.rel)}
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
        title={file.rel}
        data-rel={file.rel}
        className={`${styles.row} ${isActive ? styles.active : ''} ${file.isNote ? '' : styles.attachment} ${flashing === file.rel ? styles.flash : ''}`}
        onAnimationEnd={() => setFlashing(null)}
        style={{ paddingLeft: 8 + depth * INDENT + 16 }}
        onClick={(event) => void nav.open(file.rel, { newTab: event.metaKey || event.ctrlKey })}
        onContextMenu={(event) => menuFor(event, file.rel, false)}
      >
        <span className={styles.rowIcon}>
          {isBusy ? (
            <Spinner size={12} />
          ) : file.isNote ? (
            <FileText size={13} />
          ) : (
            <File size={13} />
          )}
        </span>
        <span className={styles.name}>{file.isNote ? noteTitle(file.rel) : file.name}</span>
      </button>
    );
  };

  const renderFolder = (contents: FolderContents | undefined, depth: number) => (
    <>
      {contents?.folders.map((folder) => {
        const open = expanded.has(folder.rel);
        const isBusy = busy.has(folder.rel);
        return (
          <div key={folder.rel} role="none">
            {renaming === folder.rel ? (
              <RenameRow
                depth={depth}
                initial={folder.name}
                onDone={(name) => finishRename(folder.rel, name, true)}
              />
            ) : (
              <button
                type="button"
                role="treeitem"
                aria-expanded={open}
                aria-level={depth + 1}
                data-rel={folder.rel}
                className={`${styles.row} ${styles.folder} ${flashing === folder.rel ? styles.flash : ''}`}
                onAnimationEnd={() => setFlashing(null)}
                style={{ paddingLeft: 8 + depth * INDENT }}
                onClick={() => toggle(folder.rel)}
                onContextMenu={(event) => menuFor(event, folder.rel, true)}
              >
                <span className={`${styles.chevron} ${open ? styles.open : ''}`}>
                  {isBusy ? <Spinner size={11} /> : <ChevronRight size={12} />}
                </span>
                <span className={styles.name}>{folder.name}</span>
              </button>
            )}
            {open && (
              <div role="group" className={styles.group}>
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
      className={styles.tree}
      role="tree"
      aria-label="Files"
      onContextMenu={(event) => menuFor(event, '', true)}
    >
      {renderFolder(root, 0)}
      {empty && <p className={styles.empty}>This vault has no notes yet.</p>}
    </div>
  );
}

function displayName(rel: string): string {
  const name = fileName(rel);
  return name.toLowerCase().endsWith('.md') ? name.slice(0, -3) : name;
}

function RenameRow({
  depth,
  initial,
  onDone,
}: {
  depth: number;
  initial: string;
  onDone: (name: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const finish = (name: string) => {
    if (finished.current) return;
    finished.current = true;
    onDone(name);
  };
  return (
    <div className={styles.renameRow} style={{ paddingLeft: 8 + depth * INDENT + 16 }}>
      <input
        ref={input}
        className={styles.renameInput}
        defaultValue={initial}
        aria-label="New name"
        onBlur={(event) => finish(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') finish(event.currentTarget.value);
          if (event.key === 'Escape') finish(initial);
        }}
      />
    </div>
  );
}
