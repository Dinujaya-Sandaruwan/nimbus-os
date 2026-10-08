import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

import type { GridGeometry } from '../../shared/grid/contracts';
import { cellName, cellRange } from '../../shared/model/address';
import { openInsertFunction } from '../../shared/store/formulaInsert';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { useActiveTable } from './activeTable';
import { applyTableEdit } from './designCommands';
import { setTotalsFunction } from './totals';
import { TotalRowMenu } from './TotalRowMenu';
import styles from './TotalRowLayer.module.css';

/**
 * The arrow Excel puts beside the active cell when it's in a table's
 * total row, opening the Total Row menu: a pick sets the column's
 * function in one undoable step. Hidden while editing or scrolled away.
 */
export function TotalRowLayer({ geometry }: { geometry: GridGeometry }) {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  const active = useSheets((state) => state.selection.active);
  const editing = useSheets((state) => state.edit !== null);
  const table = useActiveTable();
  const [arrow, setArrow] = useState<HTMLButtonElement | null>(null);
  // The cell the menu is open for: moving to another closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const here = `${String(sheet.id)}!${cellName(active.row, active.col)}`;
  const open = openAt === here;

  if (!table?.totalsRow || active.row !== table.range.bottom || editing) return null;
  const index = active.col - table.range.left;
  const column = table.columns[index];
  if (!column) return null;
  const cell = geometry.rect(cellRange(active.row, active.col));
  const { cells } = geometry;
  const shown =
    cell.left < cells.left + cells.width &&
    cell.top < cells.top + cells.height &&
    cell.left + cell.width > cells.left &&
    cell.top + cell.height > cells.top;
  if (!shown) return null;
  const close = () => {
    setOpenAt(null);
    store.getState().focus();
  };
  const size = Math.min(16, cell.height);

  return (
    <>
      <button
        ref={setArrow}
        type="button"
        className={styles.arrow}
        style={{
          left: cell.left + cell.width + 1,
          top: cell.top + cell.height - size,
          width: size,
          height: size,
        }}
        aria-label="Total Row"
        aria-haspopup="menu"
        aria-expanded={open}
        tabIndex={-1}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => setOpenAt(open ? null : here)}
      >
        <ChevronDown size={12} />
      </button>
      {open && arrow && (
        <TotalRowMenu
          anchor={arrow}
          current={column.totalsFunction}
          onPick={(fn) => {
            applyTableEdit(store, 'Total Row', table, setTotalsFunction(table, index, fn));
          }}
          onMoreFunctions={() => openInsertFunction(store)}
          onClose={close}
        />
      )}
    </>
  );
}
