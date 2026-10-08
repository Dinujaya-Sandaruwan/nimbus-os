import { BetweenHorizontalStart, ListMinus } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { useSheetsStore, type SheetsStore } from '../../shared/store/store';

import { deleteCells, insertCells, naturalWay } from './cells';
import { deleteMenu, insertMenu } from './cellsMenu';

/**
 * Home's Insert split button: inserts cells where the selection is
 * (shifting them down, or right for a tall selection) or the selected rows
 * or columns, and its arrow lists the rest. `extra` adds items above, as
 * the clipboard's Insert Copied Cells.
 */
export function InsertButton({ extra }: { extra?: (store: SheetsStore) => MenuEntry[] }) {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Insert"
      size="large"
      split
      tip="Add cells, rows, columns or sheets to your workbook."
      icon={<BetweenHorizontalStart size={22} />}
      onClick={() => insertCells(store, naturalWay(store, true))}
      menu={() => insertMenu(store, extra?.(store))}
    />
  );
}

/** Home's Delete split button. */
export function DeleteButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Delete"
      size="large"
      split
      tip="Delete cells, rows, columns or sheets from your workbook."
      icon={<ListMinus size={22} />}
      onClick={() => deleteCells(store, naturalWay(store, false))}
      menu={() => deleteMenu(store)}
    />
  );
}
