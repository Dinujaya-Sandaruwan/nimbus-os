import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import {
  criteriaFrom,
  searchChecklist,
  selectAll,
  selectionFor,
  type Checklist,
  type ChecklistSelection,
} from './checklist';
import { anyTicked, joinSelections } from './checklistTicks';
import { FilterChecklist } from './FilterChecklist';
import styles from './FilterMenu.module.css';
import {
  filterMenuEntries,
  type FilterMenuActions,
  type FilterMenuState,
} from './filterMenuEntries';
import { fixedBox, menuRoom, placeMenu } from './placeMenu';
import { MenuList, type MenuEntry } from './MenuList';
import { PendingButton } from './PendingButton';
import { usePending } from './usePending';

export interface FilterMenuProps extends FilterMenuActions, Omit<FilterMenuState, 'kind'> {
  /** Where the drop-down opens, in viewport pixels: under its button. */
  position: { x: number; y: number };
  /** The column's checklist, which also says whether it holds text, numbers or dates. */
  checklist: Checklist;
  /** Closes the drop-down: on Cancel, Escape or a press outside it. */
  onClose: () => void;
}

const MENU_WIDTH = 280;
const SUBMENU_WIDTH = 240;

/**
 * A filter button's drop-down: sorts, Clear Filter, Filter by Color, Text,
 * Number or Date Filters, a search box and the checklist, with OK and
 * Cancel. Work a command starts may return a promise, which keeps the
 * drop-down open with a spinner on the command; the host closes it when
 * done.
 */
export function FilterMenu(props: FilterMenuProps) {
  const { position, checklist, criteria, onClose, onFilter } = props;
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string[]>([]);
  const [selection, setSelection] = useState(() => selectionFor(checklist, criteria));
  const [touched, setTouched] = useState(false);
  const [query, setQuery] = useState('');
  const shown = useMemo(() => searchChecklist(checklist, query), [checklist, query]);
  const [found, setFound] = useState<ChecklistSelection>(() => selectAll(shown));
  const [add, setAdd] = useState(false);
  const searching = query.trim() !== '';

  const job = useRef<() => unknown>(undefined);
  const [busy, setBusy] = useState<string>();
  const { run, pending, spinning } = usePending(() => job.current?.());
  const start = (id: string, work: () => unknown) => {
    if (pending) return;
    setBusy(id);
    job.current = work;
    run();
  };

  const final = searching ? (add ? joinSelections(selection, found) : found) : selection;
  const ok = () => {
    if (!searching && !touched) {
      onClose();
      return;
    }
    return onFilter(criteriaFrom(checklist, final));
  };

  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) closeRef.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (openRef.current.length) setOpen(openRef.current.slice(0, -1));
      else closeRef.current();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  const wrap = (entry: MenuEntry): MenuEntry => {
    if (entry.kind !== 'item') return entry;
    const { onSelect, submenu } = entry;
    return {
      ...entry,
      ...(onSelect ? { onSelect: () => start(entry.id, onSelect) } : {}),
      ...(submenu ? { submenu: submenu.map(wrap) } : {}),
    };
  };
  const entries = filterMenuEntries({ ...props, kind: checklist.kind }, props).map(wrap);

  // Stays whole inside the window, which fixed positions also measure from.
  const { x, y } = position;
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const place = () => {
      const box = fixedBox(element);
      element.style.maxHeight = `${String(menuRoom(box))}px`;
      const size = { width: MENU_WIDTH, height: element.offsetHeight };
      const { left, top, flip } = placeMenu({ x, y }, size, box, SUBMENU_WIDTH);
      element.style.left = `${String(left)}px`;
      element.style.top = `${String(top)}px`;
      element.toggleAttribute('data-flip', flip);
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [x, y]);

  return (
    <div
      ref={root}
      className={styles.menu}
      role="menu"
      aria-label={`Filter ${props.column}`}
      aria-busy={pending || undefined}
      style={{ left: position.x, top: position.y }}
    >
      <MenuList entries={entries} busy={busy} spinning={spinning} open={open} onOpen={setOpen} />
      <input
        className={styles.search}
        type="search"
        placeholder="Search"
        aria-label="Search"
        value={query}
        onFocus={() => setOpen([])}
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          setFound(selectAll(searchChecklist(checklist, next)));
        }}
      />
      <FilterChecklist
        checklist={shown}
        selection={searching ? found : selection}
        searching={searching}
        onChange={(next) => {
          if (searching) setFound(next);
          else {
            setSelection(next);
            setTouched(true);
          }
        }}
      />
      {searching && (
        <label className={styles.add}>
          <input type="checkbox" checked={add} onChange={(event) => setAdd(event.target.checked)} />
          Add current selection to filter
        </label>
      )}
      <div className={styles.buttons}>
        <PendingButton
          primary
          disabled={!anyTicked(final)}
          pending={pending && busy === 'ok'}
          spinning={spinning && busy === 'ok'}
          onClick={() => start('ok', ok)}
        >
          OK
        </PendingButton>
        <PendingButton pending={false} spinning={false} disabled={pending} onClick={onClose}>
          Cancel
        </PendingButton>
      </div>
    </div>
  );
}
