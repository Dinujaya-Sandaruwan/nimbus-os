import { ChevronDown, ChevronUp } from 'lucide-react';

import { FileIcon } from '@/icons/files/FileIcon';
import { formatBytes } from '@/lib/format';
import type { FileEntry } from '@/system/fs';
import { typeOfEntry } from '@/system/fs/types';

import styles from './Files.module.css';
import { RenameField } from './RenameField';
import type { SortKey, SortOrder } from './sort';

export interface ItemHandlers {
  selected: Set<string>;
  renaming: string | null;
  dropTarget: string | null;
  cutPaths: Set<string>;
  thumbnails: Map<string, string>;
  home: string;
  onItemPointerDown: (entry: FileEntry, event: React.PointerEvent) => void;
  onItemOpen: (entry: FileEntry) => void;
  onItemContextMenu: (entry: FileEntry, event: React.MouseEvent) => void;
  onRenameCommit: (entry: FileEntry, name: string) => void;
  onRenameCancel: () => void;
  onItemDragStart: (entry: FileEntry, event: React.DragEvent) => void;
  onItemDragOver: (entry: FileEntry, event: React.DragEvent) => void;
  onItemDragLeave: (entry: FileEntry) => void;
  onItemDrop: (entry: FileEntry, event: React.DragEvent) => void;
}

function itemProps(entry: FileEntry, handlers: ItemHandlers) {
  return {
    'data-path': entry.path,
    'data-selected': handlers.selected.has(entry.path) || undefined,
    'data-drop-target': handlers.dropTarget === entry.path || undefined,
    'data-cut': handlers.cutPaths.has(entry.path) || undefined,
    'data-hidden': entry.name.startsWith('.') || undefined,
    draggable: handlers.renaming !== entry.path,
    onPointerDown: (event: React.PointerEvent) => handlers.onItemPointerDown(entry, event),
    onDoubleClick: () => handlers.onItemOpen(entry),
    onContextMenu: (event: React.MouseEvent) => handlers.onItemContextMenu(entry, event),
    onDragStart: (event: React.DragEvent) => handlers.onItemDragStart(entry, event),
    onDragOver: (event: React.DragEvent) => handlers.onItemDragOver(entry, event),
    onDragLeave: () => handlers.onItemDragLeave(entry),
    onDrop: (event: React.DragEvent) => handlers.onItemDrop(entry, event),
  };
}

export function GridView({ entries, handlers }: { entries: FileEntry[]; handlers: ItemHandlers }) {
  return (
    <div className={styles.grid} role="listbox" aria-multiselectable aria-label="Files">
      {entries.map((entry) => (
        <div
          key={entry.path}
          className={styles.gridItem}
          role="option"
          aria-selected={handlers.selected.has(entry.path)}
          {...itemProps(entry, handlers)}
        >
          <div className={styles.gridIcon}>
            <FileIcon
              entry={entry}
              size={64}
              home={handlers.home}
              thumbnail={handlers.thumbnails.get(entry.path)}
            />
          </div>
          {handlers.renaming === entry.path ? (
            <RenameField
              name={entry.name}
              multiline
              onCommit={(name) => handlers.onRenameCommit(entry, name)}
              onCancel={handlers.onRenameCancel}
            />
          ) : (
            <span className={styles.gridLabel}>{entry.name}</span>
          )}
        </div>
      ))}
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'modified', label: 'Date Modified' },
  { key: 'size', label: 'Size' },
  { key: 'kind', label: 'Kind' },
];

export function ListView({
  entries,
  handlers,
  sort,
  onSort,
}: {
  entries: FileEntry[];
  handlers: ItemHandlers;
  sort: SortOrder;
  onSort: (key: SortKey) => void;
}) {
  return (
    <div className={styles.list} role="grid" aria-label="Files">
      <div className={styles.listHeader} role="row">
        {COLUMNS.map((column) => (
          <button
            key={column.key}
            type="button"
            role="columnheader"
            className={styles.listColumn}
            data-column={column.key}
            data-active={sort.key === column.key || undefined}
            onClick={() => onSort(column.key)}
          >
            {column.label}
            {sort.key === column.key &&
              (sort.direction === 1 ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
          </button>
        ))}
      </div>
      {entries.map((entry) => {
        const type = typeOfEntry(entry);
        return (
          <div
            key={entry.path}
            className={styles.listRow}
            role="row"
            aria-selected={handlers.selected.has(entry.path)}
            {...itemProps(entry, handlers)}
          >
            <span className={styles.listName} data-column="name">
              <FileIcon
                entry={entry}
                size={18}
                home={handlers.home}
                thumbnail={handlers.thumbnails.get(entry.path)}
              />
              {handlers.renaming === entry.path ? (
                <RenameField
                  name={entry.name}
                  onCommit={(name) => handlers.onRenameCommit(entry, name)}
                  onCancel={handlers.onRenameCancel}
                />
              ) : (
                <span className={styles.listNameText}>{entry.name}</span>
              )}
            </span>
            <span data-column="modified">{dateFormat.format(entry.mtime)}</span>
            <span data-column="size">
              {type.category === 'folder' ? '--' : formatBytes(entry.size)}
            </span>
            <span data-column="kind">{type.kind}</span>
          </div>
        );
      })}
    </div>
  );
}
