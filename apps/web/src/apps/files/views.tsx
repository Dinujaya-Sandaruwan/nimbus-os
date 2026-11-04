import { ChevronDown, ChevronUp } from 'lucide-react';
import { Fragment } from 'react';

import { FileIcon } from '@/icons/files/FileIcon';
import { formatBytes } from '@/lib/format';
import { isBook } from '@/system/books/covers';
import type { FileEntry } from '@/system/fs';
import { typeOfEntry } from '@/system/fs/types';

import { BookCover } from './BookCover';
import styles from './Files.module.css';
import { LockBadge, type LockState } from './locks/LockBadge';
import { modifiedText } from './modified';
import { RenameField } from './RenameField';
import { Poster } from './Poster';
import { isScreening, isShelf } from './shelf';
import type { SortKey, SortOrder } from './sort';

/** Room for a book's cover: on a shelf, among other files, and in a list row. Mirrored in CSS. */
const SHELF_COVER = { width: 112, height: 164 };
const GRID_COVER = { width: 76, height: 72 };
const LIST_COVER = { width: 18, height: 18 };

export interface ItemHandlers {
  selected: Set<string>;
  renaming: string | null;
  dropTarget: string | null;
  cutPaths: Set<string>;
  thumbnails: Map<string, string>;
  home: string;
  /** Where a search result lives, or null when it's not a search. */
  whereOf: ((entry: FileEntry) => { short: string; full: string }) | null;
  lockOf: (entry: FileEntry) => LockState | null;
  onItemPointerDown: (entry: FileEntry, event: React.PointerEvent) => void;
  onItemOpen: (entry: FileEntry) => void;
  onItemHover: (entry: FileEntry) => void;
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
    onPointerEnter: () => handlers.onItemHover(entry),
    onContextMenu: (event: React.MouseEvent) => handlers.onItemContextMenu(entry, event),
    onDragStart: (event: React.DragEvent) => handlers.onItemDragStart(entry, event),
    onDragOver: (event: React.DragEvent) => handlers.onItemDragOver(entry, event),
    onDragLeave: () => handlers.onItemDragLeave(entry),
    onDrop: (event: React.DragEvent) => handlers.onItemDrop(entry, event),
  };
}

interface WhereProps {
  entry: FileEntry;
  handlers: ItemHandlers;
  className?: string;
}

/** The padlock, if this is a password-protected folder. */
function Padlock({
  entry,
  handlers,
  inline,
}: {
  entry: FileEntry;
  handlers: ItemHandlers;
  inline?: boolean;
}) {
  const state = handlers.lockOf(entry);
  return state && <LockBadge state={state} inline={inline} />;
}

/** A result's folder. It's cut from the left: the end of a path is what tells two apart. */
function Where({ entry, handlers, className }: WhereProps) {
  const where = handlers.whereOf?.(entry);
  return (
    where && (
      <span className={className} title={where.full}>
        <bdi>{where.short}</bdi>
      </span>
    )
  );
}

/** A file's icon, its thumbnail if it's a picture, or its poster if it's a film. */
function Picture({
  entry,
  handlers,
  size,
}: {
  entry: FileEntry;
  handlers: ItemHandlers;
  size: number;
}) {
  const thumbnail = handlers.thumbnails.get(entry.path);
  if (thumbnail && typeOfEntry(entry).category === 'video') {
    return <Poster src={thumbnail} small={size < 32} />;
  }
  return <FileIcon entry={entry} size={size} home={handlers.home} thumbnail={thumbnail} />;
}

export function GridView({ entries, handlers }: { entries: FileEntry[]; handlers: ItemHandlers }) {
  const shelf = isShelf(entries);
  const screening = !shelf && isScreening(entries);
  return (
    <div
      className={styles.grid}
      role="listbox"
      aria-multiselectable
      aria-label="Files"
      data-shelf={shelf || undefined}
      data-screening={screening || undefined}
    >
      {entries.map((entry) => (
        <div
          key={entry.path}
          className={styles.gridItem}
          role="option"
          aria-selected={handlers.selected.has(entry.path)}
          {...itemProps(entry, handlers)}
        >
          <div className={styles.gridIcon}>
            {isBook(entry) ? (
              <BookCover entry={entry} {...(shelf ? SHELF_COVER : GRID_COVER)} />
            ) : (
              <Picture entry={entry} handlers={handlers} size={64} />
            )}
            <Padlock entry={entry} handlers={handlers} />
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
          <Where entry={entry} handlers={handlers} className={styles.gridWhere} />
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
  const results = Boolean(handlers.whereOf);
  return (
    <div className={styles.list} role="grid" aria-label="Files" data-results={results || undefined}>
      <div className={styles.listHeader} role="row">
        {COLUMNS.filter((column) => !results || column.key !== 'kind').map((column) => (
          <Fragment key={column.key}>
            <button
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
            {results && column.key === 'name' && (
              <span role="columnheader" className={styles.listColumn} data-column="where">
                Where
              </span>
            )}
          </Fragment>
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
              {isBook(entry) ? (
                <BookCover entry={entry} {...LIST_COVER} />
              ) : (
                <Picture entry={entry} handlers={handlers} size={18} />
              )}
              {handlers.renaming === entry.path ? (
                <RenameField
                  name={entry.name}
                  onCommit={(name) => handlers.onRenameCommit(entry, name)}
                  onCancel={handlers.onRenameCancel}
                />
              ) : (
                <span className={styles.listNameText}>{entry.name}</span>
              )}
              <Padlock entry={entry} handlers={handlers} inline />
            </span>
            {results && <Where entry={entry} handlers={handlers} className={styles.listWhere} />}
            <span data-column="modified">
              {modifiedText(entry.mtime, (date) => dateFormat.format(date))}
            </span>
            <span data-column="size">
              {type.category === 'folder' ? '—' : formatBytes(entry.size)}
            </span>
            {!results && <span data-column="kind">{type.kind}</span>}
          </div>
        );
      })}
    </div>
  );
}
