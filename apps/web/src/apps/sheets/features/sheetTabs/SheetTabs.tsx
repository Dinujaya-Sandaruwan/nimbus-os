import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { contrastText } from '@/components/office/color';
import { openContextMenu } from '@/shell/menu/context-menu';

import type { Sheet } from '../../shared/model/sheet';
import { cssColor } from '../../shared/render/colors';
import { finishEdit } from '../../shared/store/editKeys';
import {
  copySheet,
  insertSheet,
  moveSheet,
  renameSheet,
  sheetsFixed,
  visibleSheets,
} from '../../shared/store/sheetOps';
import { useSheets, useSheetsStore, type SheetsStore } from '../../shared/store/store';

import styles from './SheetTabs.module.css';
import { renameRequest, SHEET_NAME_PROBLEM, tabMenu } from './tabMenu';

/** How far a tab must be dragged before it moves rather than clicks. */
const DRAG_SLOP = 5;

interface Drag {
  sheetId: number;
  pointerId: number;
  x: number;
  /** Where the tab would drop: the workbook index it goes before, and where the marker shows. */
  drop: { index: number; left: number } | null;
  copy: boolean;
}

/**
 * Shows a sheet as clicking its tab does. Typing into a cell ends first,
 * unless it's a formula, which can point at cells on the other sheet.
 */
function showSheet(store: SheetsStore, sheetId: number) {
  const { edit, activeSheet } = store.getState();
  if (sheetId === activeSheet) return;
  if (edit && !edit.text.startsWith('=') && !finishEdit(store, null)) return;
  store.getState().setActiveSheet(sheetId);
}

/** Where a tab dragged to `x` would drop, from the tabs as they're laid out. */
function dropAt(strip: HTMLElement, x: number, count: number): Drag['drop'] {
  const tabs = Array.from(strip.querySelectorAll<HTMLElement>('[data-sheet-index]'));
  const box = strip.getBoundingClientRect();
  for (const tab of tabs) {
    const rect = tab.getBoundingClientRect();
    if (x < rect.left + rect.width / 2)
      return {
        index: Number(tab.dataset.sheetIndex),
        left: rect.left - box.left + strip.scrollLeft,
      };
  }
  const last = tabs[tabs.length - 1]?.getBoundingClientRect();
  return { index: count, left: (last ? last.right - box.left : 0) + strip.scrollLeft };
}

function TabLabel({ sheet, onDone }: { sheet: Sheet; onDone: (name: string | null) => void }) {
  const done = useRef(false);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  return (
    <input
      className={styles.rename}
      aria-label="Sheet name"
      defaultValue={sheet.name}
      maxLength={31}
      spellCheck={false}
      size={Math.max(4, sheet.name.length + 1)}
      ref={(input) => {
        if (input && document.activeElement !== input) {
          input.focus();
          input.select();
        }
      }}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        event.stopPropagation();
        if (event.key === 'Enter') finish(event.currentTarget.value);
        else if (event.key === 'Escape') finish(null);
      }}
      onBlur={(event) => finish(event.currentTarget.value)}
    />
  );
}

/**
 * The sheet tabs at the bottom left: arrows to scroll through many, a tab
 * per visible sheet, and New Sheet. Click to show a sheet, double-click
 * to rename it, drag to move it (with Ctrl to copy) and right-click for
 * the rest.
 */
export function SheetTabs() {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  const workbook = useSheets((state) => state.engine.workbook);
  const activeSheet = useSheets((state) => state.activeSheet);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const sheets = visibleSheets(workbook);
  // Protect Workbook: no adding, renaming or dragging sheets about.
  const fixed = sheetsFixed(store);

  // The tab showing scrolls into view, as after Ctrl+Page Down past the last one in sight.
  useLayoutEffect(() => {
    const tab = strip.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (tab && 'scrollIntoView' in tab) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeSheet, sheets.length]);

  const rename = (sheetId: number) => {
    showSheet(store, sheetId);
    if (fixed) return;
    setRenaming(sheetId);
  };

  // Rename Sheet on Home's Format menu asks from outside the strip.
  useEffect(
    () =>
      renameRequest.subscribe((request) => {
        if (request?.store !== store) return;
        renameRequest.setState(null, true);
        setRenaming(request.sheetId);
      }),
    [store],
  );

  const finishRename = (sheetId: number, name: string | null) => {
    setRenaming(null);
    const problem = name === null ? null : renameSheet(store, sheetId, name.trim() ? name : '');
    if (problem) store.getState().openDialog(SHEET_NAME_PROBLEM, problem);
    else store.getState().focus();
  };

  const scrollTabs = (by: 1 | -1, toEnd: boolean) => {
    const element = strip.current;
    if (!element) return;
    if (toEnd) element.scrollLeft = by > 0 ? element.scrollWidth : 0;
    else element.scrollLeft += by * Math.max(60, element.clientWidth / 3);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>, sheetId: number) => {
    if (event.button !== 0 || renaming === sheetId) return;
    showSheet(store, sheetId);
    if (fixed) return;
    const tab = event.currentTarget;
    if ('setPointerCapture' in tab) tab.setPointerCapture(event.pointerId);
    setDrag({
      sheetId,
      pointerId: event.pointerId,
      x: event.clientX,
      drop: null,
      copy: event.ctrlKey || event.metaKey,
    });
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (drag?.pointerId !== event.pointerId || !strip.current) return;
    if (!drag.drop && Math.abs(event.clientX - drag.x) < DRAG_SLOP) return;
    const drop = dropAt(strip.current, event.clientX, workbook.sheets.length);
    setDrag({ ...drag, drop, copy: event.ctrlKey || event.metaKey });
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (drag?.pointerId !== event.pointerId) return;
    setDrag(null);
    if (drag.drop) {
      if (drag.copy) copySheet(store, drag.sheetId, drag.drop.index);
      else moveSheet(store, drag.sheetId, drag.drop.index);
    }
    store.getState().focus();
  };

  return (
    <div className={styles.tabs}>
      <button
        type="button"
        className={styles.nav}
        aria-label="Scroll to the previous sheet"
        title="Scroll to the previous sheet. Ctrl+click to scroll to the first sheet."
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => scrollTabs(-1, event.ctrlKey || event.metaKey)}
      >
        <ChevronLeft size={14} />
      </button>
      <button
        type="button"
        className={styles.nav}
        aria-label="Scroll to the next sheet"
        title="Scroll to the next sheet. Ctrl+click to scroll to the last sheet."
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => scrollTabs(1, event.ctrlKey || event.metaKey)}
      >
        <ChevronRight size={14} />
      </button>
      <div ref={strip} className={styles.strip} role="tablist" aria-label="Sheets">
        {sheets.map((sheet) => {
          const selected = sheet.id === activeSheet;
          const color = cssColor(sheet.tabColor);
          return (
            <div
              key={sheet.id}
              role="tab"
              tabIndex={-1}
              aria-selected={selected}
              className={styles.tab}
              data-sheet-index={workbook.sheets.indexOf(sheet)}
              data-dragging={drag?.drop && drag.sheetId === sheet.id ? '' : undefined}
              style={
                color
                  ? selected
                    ? { boxShadow: `inset 0 -3px 0 ${color}` }
                    : { background: color, color: contrastText(color) }
                  : undefined
              }
              title={sheet.name}
              onMouseDown={(event) => {
                if (renaming !== sheet.id) event.preventDefault();
              }}
              onPointerDown={(event) => onPointerDown(event, sheet.id)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
              onDoubleClick={() => rename(sheet.id)}
              onContextMenu={(event) => {
                showSheet(store, sheet.id);
                openContextMenu(event, tabMenu(store, sheet.id, rename));
              }}
            >
              {renaming === sheet.id ? (
                <TabLabel sheet={sheet} onDone={(name) => finishRename(sheet.id, name)} />
              ) : (
                sheet.name
              )}
            </div>
          );
        })}
        {drag?.drop && (
          <span
            className={styles.marker}
            data-copy={drag.copy || undefined}
            style={{ left: drag.drop.left }}
            aria-hidden
          />
        )}
      </div>
      <button
        type="button"
        className={styles.add}
        aria-label="New sheet"
        disabled={fixed}
        title="New sheet (Shift+F11)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          insertSheet(store);
          store.getState().focus();
        }}
      >
        <Plus size={15} />
      </button>
    </div>
  );
}
