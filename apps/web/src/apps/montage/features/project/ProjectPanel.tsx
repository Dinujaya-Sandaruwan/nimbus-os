/**
 * The Project panel: the project's media, sequences and bins, in a list
 * or as icons. Files are imported by dropping them here or from the File
 * menu; items drag into bins, and double-clicking opens them.
 */
import { ChevronLeft, FolderPlus, Import, LayoutGrid, List, Search, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import { useWindow } from '@/shell/window/WindowContext';
import { carriesFiles } from '@/system/fs/dnd';

import { carriesItems, setDraggedItems } from '../../shared/dnd';
import type { Id, ProjectItem } from '../../shared/model/types';
import { useMontage, useMontageStore } from '../../shared/store/store';
import { chooseImport, deleteSelected, dropOnBin, makeBin } from './actions';
import { IconView } from './IconView';
import { ListView } from './ListView';
import { backgroundMenu, itemMenu } from './menu';
import { useOfflineItems } from '../../shared/media/offline';
import { ICON_SIZES, useProjectPrefs } from './prefs';
import styles from './Project.module.css';
import { clickSelect, listRows, stepSelect, type Selection } from './rows';
import type { ItemEvents } from './views';

/** The open bin and the bins above it, outermost first. */
function binPath(items: Record<Id, ProjectItem>, binId: Id | null): ProjectItem[] {
  const path: ProjectItem[] = [];
  for (
    let bin = binId ? items[binId] : undefined;
    bin;
    bin = bin.binId ? items[bin.binId] : undefined
  )
    path.unshift(bin);
  return path;
}

export function ProjectPanel() {
  const store = useMontageStore();
  const { id: windowId } = useWindow();
  const project = useMontage((s) => s.project);
  const name = useMontage((s) => s.name);
  const currentBin = useMontage((s) => s.currentBin);
  const selectedItems = useMontage((s) => s.selectedItems);
  const status = useMontage((s) => s.status);
  const { view, sort, iconSize, setView, setIconSize } = useProjectPrefs();
  const offline = useOfflineItems(project);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<ReadonlySet<Id>>(new Set());
  const [dropTarget, setDropTarget] = useState<{ bin: Id | null } | null>(null);
  // A drop target with a null bin is the panel itself, which drops into the open bin.
  const body = useRef<HTMLDivElement>(null);
  const marks = useRef<Pick<Selection, 'anchor' | 'lead'>>({ anchor: null, lead: null });

  const rows = useMemo(
    () => listRows(project, currentBin, query, sort, view === 'list' ? expanded : new Set()),
    [project, currentBin, query, sort, view, expanded],
  );
  const order = useMemo(() => rows.map((row) => row.item.id), [rows]);
  const selected = useMemo(() => new Set(selectedItems), [selectedItems]);
  const path = binPath(project.items, currentBin);

  const select = (next: Selection) => {
    marks.current = { anchor: next.anchor, lead: next.lead };
    store.getState().set({ selectedItems: next.selected });
  };
  const selection = (): Selection => ({
    selected: store.getState().selectedItems,
    ...marks.current,
  });

  const openBin = (binId: Id | null) => {
    setQuery('');
    store.getState().set({ currentBin: binId, selectedItems: [] });
  };

  const open = (item: ProjectItem) => {
    const state = store.getState();
    if (item.kind === 'bin') openBin(item.id);
    else if (item.kind === 'sequence') state.openSequence(item.id);
    else
      state.set({
        source: { itemId: item.id, time: item.kind === 'media' ? (item.range?.start ?? 0) : 0 },
      });
  };

  const acceptDrag = (event: React.DragEvent) => {
    const items = carriesItems(event.dataTransfer);
    if (!items && !carriesFiles(event.dataTransfer)) return false;
    event.preventDefault();
    event.dataTransfer.dropEffect = items ? 'move' : 'copy';
    return true;
  };

  const events: ItemEvents = {
    press: (event, id) => {
      if (event.button === 2 && selected.has(id)) return;
      if (event.button !== 0 && event.button !== 2) return;
      const toggle = event.metaKey || event.ctrlKey;
      // Pressing an already-selected item keeps the selection so it can be dragged.
      if (!toggle && !event.shiftKey && selected.has(id)) return;
      select(clickSelect(selection(), order, id, { toggle, range: event.shiftKey }));
    },
    click: (event, id) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || selectedItems.length < 2) return;
      select(clickSelect(selection(), order, id, { toggle: false, range: false }));
    },
    open,
    contextMenu: (event, id) => {
      if (!selected.has(id))
        select(clickSelect(selection(), order, id, { toggle: false, range: false }));
      openContextMenu(event, itemMenu(store, windowId, offline));
    },
    dragStart: (event, id) => {
      setDraggedItems(event.dataTransfer, selected.has(id) ? selectedItems : [id]);
    },
    dragOver: (event, binId) => {
      if (!acceptDrag(event)) return;
      event.stopPropagation();
      setDropTarget({ bin: binId });
    },
    drop: (event, binId) => {
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(null);
      dropOnBin(store, event.dataTransfer, binId, windowId);
    },
  };

  const viewProps = {
    rows,
    offline,
    selected,
    dropTarget: dropTarget?.bin ?? null,
    events,
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if ((event.target as HTMLElement).tagName === 'INPUT') return;
    const state = store.getState();
    const columns = view === 'icon' ? iconColumns(body.current) : 1;
    const step = (by: number) => {
      event.preventDefault();
      select(stepSelect(selection(), order, by, event.shiftKey));
    };
    const only =
      state.selectedItems.length === 1
        ? state.project.items[state.selectedItems[0] ?? '']
        : undefined;
    switch (event.key) {
      case 'ArrowDown':
        if (event.metaKey && only) {
          event.preventDefault();
          open(only);
        } else step(columns);
        break;
      case 'ArrowUp':
        if (event.metaKey && currentBin) {
          event.preventDefault();
          openBin(project.items[currentBin]?.binId ?? null);
        } else step(-columns);
        break;
      case 'ArrowRight':
      case 'ArrowLeft': {
        const right = event.key === 'ArrowRight';
        if (view === 'icon') step(right ? 1 : -1);
        else if (only?.kind === 'bin') {
          event.preventDefault();
          setExpanded((set) => {
            const next = new Set(set);
            if (right) next.add(only.id);
            else next.delete(only.id);
            return next;
          });
        }
        break;
      }
      case 'Enter':
        if (only) {
          event.preventDefault();
          state.set({ renamingItem: only.id });
        }
        break;
      case 'Backspace':
      case 'Delete':
        event.preventDefault();
        void deleteSelected(store, windowId);
        break;
      case 'a':
        if (event.metaKey || event.ctrlKey) {
          event.preventDefault();
          select({ selected: order, anchor: order[0] ?? null, lead: order.at(-1) ?? null });
        }
        break;
    }
  };

  return (
    <div className={styles.panel} onKeyDown={onKeyDown}>
      <div className={styles.header}>
        <div className={styles.crumbs}>
          {currentBin && (
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Up one bin"
              title="Up one bin (⌘↑)"
              onClick={() => {
                openBin(project.items[currentBin]?.binId ?? null);
              }}
            >
              <ChevronLeft size={14} />
            </button>
          )}
          <button
            type="button"
            className={styles.crumb}
            onClick={() => {
              openBin(null);
            }}
          >
            {name}
          </button>
          {path.map((bin) => (
            <button
              key={bin.id}
              type="button"
              className={styles.crumb}
              onClick={() => {
                openBin(bin.id);
              }}
            >
              / {bin.name}
            </button>
          ))}
        </div>
        <label className={styles.search}>
          <Search size={12} />
          <input
            type="search"
            placeholder="Search"
            value={query}
            spellCheck={false}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setQuery('');
            }}
          />
        </label>
      </div>
      <div
        ref={body}
        className={styles.body}
        tabIndex={0}
        data-drop={dropTarget?.bin === null || undefined}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget || (event.target as HTMLElement).dataset.empty)
            select({ selected: [], anchor: null, lead: null });
        }}
        onContextMenu={(event) => {
          if ((event.target as HTMLElement).closest('[data-item-id]')) return;
          openContextMenu(event, backgroundMenu(store, windowId));
        }}
        onDragOver={(event) => {
          if (acceptDrag(event)) setDropTarget({ bin: null });
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setDropTarget(null);
        }}
        onDrop={(event) => {
          events.drop(event, currentBin);
        }}
      >
        {rows.length === 0 ? (
          <div className={styles.empty} data-empty="">
            {query
              ? 'No items match your search.'
              : 'Import media to start. Drop files or folders here, or choose File › Import.'}
          </div>
        ) : view === 'list' ? (
          <ListView
            {...viewProps}
            expanded={expanded}
            onToggle={(id) => {
              setExpanded((set) => {
                const next = new Set(set);
                if (!next.delete(id)) next.add(id);
                return next;
              });
            }}
          />
        ) : (
          <IconView {...viewProps} />
        )}
      </div>
      <div className={styles.footer}>
        <div className={styles.group} role="radiogroup" aria-label="View">
          <button
            type="button"
            role="radio"
            className={styles.iconButton}
            aria-checked={view === 'list'}
            aria-label="List view"
            title="List view"
            onClick={() => {
              setView('list');
            }}
          >
            <List size={14} />
          </button>
          <button
            type="button"
            role="radio"
            className={styles.iconButton}
            aria-checked={view === 'icon'}
            aria-label="Icon view"
            title="Icon view"
            onClick={() => {
              setView('icon');
            }}
          >
            <LayoutGrid size={14} />
          </button>
        </div>
        {view === 'icon' && (
          <input
            type="range"
            className={styles.zoom}
            aria-label="Icon size"
            min={0}
            max={ICON_SIZES.length - 1}
            value={iconSize}
            onChange={(event) => {
              setIconSize(Number(event.target.value));
            }}
          />
        )}
        <span className={styles.status}>
          {status ?? `${String(rows.length)} ${rows.length === 1 ? 'item' : 'items'}`}
          {selectedItems.length > 0 && !status && `, ${String(selectedItems.length)} selected`}
        </span>
        <div className={styles.group}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Import"
            title="Import (⌃I)"
            onClick={() => void chooseImport(store, windowId)}
          >
            <Import size={14} />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="New Bin"
            title="New Bin (⌃/)"
            onClick={() => {
              makeBin(store);
            }}
          >
            <FolderPlus size={14} />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Clear"
            title="Clear (⌫)"
            disabled={!selectedItems.length}
            onClick={() => void deleteSelected(store, windowId)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** How many tiles fit across the icon view, for moving up and down a row. */
function iconColumns(container: HTMLElement | null): number {
  const tiles = container?.querySelectorAll<HTMLElement>('[data-item-id]');
  const first = tiles?.[0];
  if (!tiles || !first) return 1;
  let columns = 0;
  for (const tile of tiles) {
    if (tile.offsetTop !== first.offsetTop) break;
    columns++;
  }
  return Math.max(1, columns);
}
