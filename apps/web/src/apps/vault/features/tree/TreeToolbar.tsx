import {
  ArrowDownUp,
  ChevronsDownUp,
  ChevronsUpDown,
  FilePlus,
  FolderPlus,
  LocateFixed,
} from 'lucide-react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { IconButton } from '../../shared/ui';

import styles from './FileTree.module.css';
import type { TreeSort } from './model';

const SORTS: { sort: TreeSort; label: string }[] = [
  { sort: 'name-asc', label: 'File Name (A to Z)' },
  { sort: 'name-desc', label: 'File Name (Z to A)' },
  { sort: 'modified-desc', label: 'Modified Time (New to Old)' },
  { sort: 'modified-asc', label: 'Modified Time (Old to New)' },
];

interface TreeToolbarProps {
  sort: TreeSort;
  onSort: (sort: TreeSort) => void;
  anyOpen: boolean;
  onToggleAll: () => void;
  /** Whether there's a note in front to point out. */
  canReveal: boolean;
  onReveal: () => void;
  onNewNote: () => Promise<void>;
  onNewFolder: () => Promise<void>;
}

/** The small row of things to do with the tree as a whole, above it. */
export function TreeToolbar({
  sort,
  onSort,
  anyOpen,
  onToggleAll,
  canReveal,
  onReveal,
  onNewNote,
  onNewFolder,
}: TreeToolbarProps) {
  const allLabel = anyOpen ? 'Collapse all' : 'Expand all';
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="File tree">
      <IconButton aria-label="New note" onClick={onNewNote}>
        <FilePlus size={15} />
      </IconButton>
      <IconButton aria-label="New folder" onClick={onNewFolder}>
        <FolderPlus size={15} />
      </IconButton>
      <button
        type="button"
        className={styles.tool}
        aria-label="Sort order"
        title="Sort order"
        onClick={(event) => {
          const entries: MenuEntry[] = SORTS.map((option) => ({
            label: option.label,
            checked: option.sort === sort,
            onSelect: () => onSort(option.sort),
          }));
          entries.splice(2, 0, { type: 'separator' });
          openContextMenu(event, entries);
        }}
      >
        <ArrowDownUp size={15} />
      </button>
      <button
        type="button"
        className={styles.tool}
        aria-label={allLabel}
        title={allLabel}
        onClick={onToggleAll}
      >
        {anyOpen ? <ChevronsDownUp size={15} /> : <ChevronsUpDown size={15} />}
      </button>
      <button
        type="button"
        className={styles.tool}
        aria-label="Show the current note"
        title="Show the current note"
        disabled={!canReveal}
        onClick={onReveal}
      >
        <LocateFixed size={15} />
      </button>
    </div>
  );
}
