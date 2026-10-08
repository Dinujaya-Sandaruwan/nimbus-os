import { ChevronDown, Filter } from 'lucide-react';
import { useState } from 'react';

import type { PaneGeometry } from '../../../shared/grid/contracts';
import { showAlert } from '../../../shared/store/alert';
import { useSheets, useSheetsStore } from '../../../shared/store/store';
import { dateSystemOf, updatePivot } from '../commands';
import { fieldName } from '../definition';
import { fieldFiltered } from '../filters';
import { renderOf } from '../query';

import styles from './PivotButtons.module.css';
import { PivotFilterMenu } from './PivotFilterMenu';

const SIZE = 16;
const INSET = 2;

/** The drop-down open: which table on the sheet, which field, and the button it hangs from. */
interface Open {
  index: number;
  field: number;
  anchor: HTMLElement;
}

/**
 * The PivotTables' field drop-down buttons, in the right of each caption
 * and filter field cell; pressing one opens the field's sort and filter
 * menu under it. A GridOverlay: the app hands it to the grid.
 */
export function PivotButtons({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  const [open, setOpen] = useState<Open>();
  const book = store.getState().engine.workbook;
  const system = dateSystemOf(book);
  const { sheet } = pane;
  const tables = sheet.pivotTables ?? [];
  const cacheOf = (cacheId: number) => book.pivotCaches?.find((cache) => cache.id === cacheId);

  const buttons = tables.flatMap((table, index) => {
    const cache = cacheOf(table.cacheId);
    if (!cache) return [];
    return renderOf(cache, table, system).cells.flatMap((cell) => {
      const { row, col, dropdown } = cell;
      if (!dropdown) return [];
      if (row < pane.rows.first || row > pane.rows.last || sheet.hiddenRows.has(row)) return [];
      if (col < pane.cols.first || col > pane.cols.last || sheet.hiddenCols.has(col)) return [];
      const rect = pane.rect({ top: row, left: col, bottom: row, right: col });
      const filtered = fieldFiltered(table, dropdown.field);
      const isOpen = open?.index === index && open.field === dropdown.field;
      return [
        <button
          key={`${String(index)}:${String(row)}:${String(col)}`}
          type="button"
          className={styles.button}
          aria-label={`${fieldName(cache, table, dropdown.field)} filter`}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          data-active={filtered || undefined}
          style={{
            left: rect.left + rect.width - SIZE - INSET,
            top: rect.top + rect.height - SIZE - INSET,
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) =>
            setOpen(
              isOpen ? undefined : { index, field: dropdown.field, anchor: event.currentTarget },
            )
          }
        >
          {filtered ? <Filter size={10} /> : <ChevronDown size={12} />}
        </button>,
      ];
    });
  });

  const table = open && tables[open.index];
  const cache = table && cacheOf(table.cacheId);
  return (
    <>
      {buttons}
      {open && table && cache && (
        <PivotFilterMenu
          cache={cache}
          table={table}
          field={open.field}
          anchor={open.anchor}
          dateSystem={system}
          onChange={(next) => {
            const error = updatePivot(store, sheet.id, open.index, next, 'Filter');
            if (error) showAlert(store, error);
          }}
          onClose={() => setOpen(undefined)}
        />
      )}
    </>
  );
}
