import { ChevronDown, FileText, Network, Plus, X } from 'lucide-react';
import { useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react';

import { openContextMenu, useContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import type { DocumentStore } from '../../shared/data/DocumentStore';
import { useDocument } from '../../shared/data/useDocument';
import { noteTitle } from '../../shared/resolve';
import { Spinner } from '../../shared/ui';

import type { Tab, TabsState } from './tabs';
import styles from './TabBar.module.css';
import { useTabRow } from './useTabRow';

export interface TabBarActions {
  activate: (id: number) => void;
  close: (id: number) => void;
  closeOthers: (id: number) => void;
  closeToRight: (id: number) => void;
  closeAll: () => void;
  /** Moves a tab so it sits at this place in the row, counted before the move. */
  move: (id: number, place: number) => void;
  newTab: () => void;
  /** Shows a note in the file tree. */
  reveal: (rel: string) => void;
  showInFiles: (rel: string) => void;
}

interface TabBarProps {
  state: TabsState;
  store: DocumentStore;
  actions: TabBarActions;
}

/** The row of open notes, each saying whether it's loading, saving or unsaved. */
export function TabBar({ state, store, actions }: TabBarProps) {
  const row = useRef<HTMLDivElement>(null);
  const dragged = useRef<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);

  const edges = useTabRow(row, state.active, state.tabs.length);

  /** Every tab in one list, for when the row can't show them all. */
  const showAllTabs = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    useContextMenu.getState().open(
      { x: box.left, y: box.bottom + 2 },
      state.tabs.map((tab) => ({
        label: titleOf(tab),
        checked: tab.id === state.active,
        onSelect: () => actions.activate(tab.id),
      })),
    );
  };

  /** Which gap in the row the pointer is nearest, as a place in the row. */
  const placeAt = (x: number) => {
    const tabs = [...(row.current?.querySelectorAll('[data-tab]') ?? [])];
    const after = tabs.findIndex((tab) => {
      const box = tab.getBoundingClientRect();
      return x < box.left + box.width / 2;
    });
    return after === -1 ? tabs.length : after;
  };

  const onDragOver = (event: DragEvent) => {
    if (dragged.current === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropAt(placeAt(event.clientX));
  };

  const onDrop = (event: DragEvent) => {
    if (dragged.current === null) return;
    event.preventDefault();
    actions.move(dragged.current, placeAt(event.clientX));
    dragged.current = null;
    setDropAt(null);
  };

  const menuFor = (event: MouseEvent, tab: Tab, at: number) => {
    event.preventDefault();
    event.stopPropagation();
    const noOthers = state.tabs.length < 2;
    const entries: MenuEntry[] = [
      { label: 'Close', shortcut: '⌥⇧W', onSelect: () => actions.close(tab.id) },
      {
        label: 'Close Others',
        disabled: noOthers,
        onSelect: () => actions.closeOthers(tab.id),
      },
      {
        label: 'Close Tabs to the Right',
        disabled: at === state.tabs.length - 1,
        onSelect: () => actions.closeToRight(tab.id),
      },
      { label: 'Close All', onSelect: actions.closeAll },
    ];
    if (tab.kind === 'note') {
      entries.push(
        { type: 'separator' },
        {
          label: 'Reveal in File Tree',
          onSelect: () => actions.reveal(tab.rel),
        },
        {
          label: 'Show in Files',
          onSelect: () => actions.showInFiles(tab.rel),
        },
        {
          label: 'Copy Path',
          onSelect: () => void navigator.clipboard.writeText(tab.rel),
        },
      );
    }
    openContextMenu(event, entries);
  };

  return (
    <div className={styles.bar}>
      <div
        ref={row}
        className={[styles.row, edges.before && styles.moreBefore, edges.after && styles.moreAfter]
          .filter(Boolean)
          .join(' ')}
        role="tablist"
        aria-label="Open notes"
        // A mouse wheel only goes up and down, but the row only goes sideways.
        onWheel={(event) => {
          if (row.current && !event.deltaX) row.current.scrollLeft += event.deltaY;
        }}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onDragLeave={(event) => {
          if (!row.current?.contains(event.relatedTarget as Node | null)) setDropAt(null);
        }}
      >
        {state.tabs.map((tab, at) => (
          <TabItem
            key={tab.id}
            tab={tab}
            store={store}
            active={tab.id === state.active}
            dropBefore={dropAt === at}
            dropAfter={dropAt === state.tabs.length && at === state.tabs.length - 1}
            onActivate={actions.activate}
            onClose={actions.close}
            onContextMenu={(event) => menuFor(event, tab, at)}
            onDragStart={(event) => {
              dragged.current = tab.id;
              event.dataTransfer.effectAllowed = 'move';
              // Some browsers won't start a drag that carries nothing.
              event.dataTransfer.setData('text/plain', tab.rel);
            }}
            onDragEnd={() => {
              dragged.current = null;
              setDropAt(null);
            }}
          />
        ))}
      </div>
      {(edges.before || edges.after) && (
        <button
          type="button"
          className={styles.add}
          aria-label="All open tabs"
          title="All open tabs"
          onClick={showAllTabs}
        >
          <ChevronDown size={14} />
        </button>
      )}
      <button
        type="button"
        className={styles.add}
        aria-label="New tab"
        title="New tab (⌥⇧T)"
        onClick={actions.newTab}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

function titleOf(tab: Tab): string {
  if (tab.kind === 'graph') return 'Graph';
  if (tab.kind === 'home') return 'New tab';
  return noteTitle(tab.rel);
}

interface TabItemProps {
  tab: Tab;
  store: DocumentStore;
  active: boolean;
  dropBefore: boolean;
  dropAfter: boolean;
  onActivate: (id: number) => void;
  onClose: (id: number) => void;
  onContextMenu: (event: MouseEvent) => void;
  onDragStart: (event: DragEvent) => void;
  onDragEnd: () => void;
}

function TabItem(props: TabItemProps) {
  const { tab } = props;
  if (tab.kind === 'note') return <NoteTab {...props} />;
  const name = titleOf(tab);
  const icon = tab.kind === 'graph' ? <Network size={13} /> : <FileText size={13} />;
  return <TabShell {...props} title={name} label={name} icon={icon} />;
}

function NoteTab(props: TabItemProps) {
  const { tab, store } = props;
  const doc = useDocument(store, tab.rel);
  const busy = doc.status === 'loading' || doc.saving;
  const label = titleOf(tab);
  return (
    <TabShell
      {...props}
      title={tab.rel}
      label={doc.dirty ? `${label}, not saved yet` : label}
      name={label}
      icon={
        busy ? (
          <Spinner size={11} />
        ) : doc.dirty ? (
          <span className={styles.dirty} />
        ) : (
          <FileText size={13} />
        )
      }
    />
  );
}

interface TabShellProps extends TabItemProps {
  title: string;
  label: string;
  name?: string;
  icon: ReactNode;
}

function TabShell({
  tab,
  active,
  dropBefore,
  dropAfter,
  title,
  label,
  name,
  icon,
  onActivate,
  onClose,
  onContextMenu,
  onDragStart,
  onDragEnd,
}: TabShellProps) {
  const close = (event: MouseEvent) => {
    event.stopPropagation();
    onClose(tab.id);
  };
  const classes = [
    styles.tab,
    active && styles.active,
    dropBefore && styles.dropBefore,
    dropAfter && styles.dropAfter,
  ];
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      role="tab"
      data-tab={tab.id}
      aria-selected={active}
      aria-label={label}
      tabIndex={0}
      title={title}
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={() => onActivate(tab.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onActivate(tab.id);
        }
      }}
      // The browser scrolls the page on a middle press unless told this one's taken.
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault();
      }}
      onAuxClick={(event) => {
        if (event.button === 1) close(event);
      }}
      onContextMenu={onContextMenu}
    >
      <span className={styles.icon}>{icon}</span>
      <span className={styles.name}>{name ?? label}</span>
      <button
        type="button"
        className={styles.close}
        aria-label={`Close ${name ?? label}`}
        tabIndex={-1}
        onClick={close}
      >
        <X size={12} />
      </button>
    </div>
  );
}
