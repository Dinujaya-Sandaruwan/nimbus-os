import type { PivotTable } from '../../shared/model/pivot';
import { MAX_COL_WIDTH } from '../../shared/model/sheet';
import { cellFitWidth } from '../../shared/store/sizing';
import { sheetOf, type Tx } from '../../shared/store/tx';

import type { PivotRender } from './render';

/** What a caption's field drop-down takes from its cell's right (see PivotButtons). */
const DROPDOWN_ROOM = 18;
/** What an item's collapse or expand button takes from its cell's left. */
const BUTTON_ROOM = 14;

/**
 * "Autofit column widths on update": sizes the columns a table covers to the
 * table's own cells, leaving room for its buttons. A long title above the
 * table doesn't widen them, and an empty table leaves them as they are.
 */
export function fitPivotColumns(
  tx: Tx,
  sheetId: number,
  table: PivotTable,
  render: PivotRender,
): void {
  if (!table.options.autoFit || render.empty) return;
  const sheet = sheetOf(tx.workbook, sheetId);
  const system = tx.workbook.date1904 ? 1904 : 1900;
  const widest = new Map<number, number>();
  for (const { row, col, dropdown, button } of render.cells) {
    const text = cellFitWidth(sheet, tx.workbook.styles, system, row, col);
    if (!text) continue;
    const room = (dropdown ? DROPDOWN_ROOM : 0) + (button ? BUTTON_ROOM : 0);
    widest.set(col, Math.max(widest.get(col) ?? 0, text + room));
  }
  for (const [col, width] of widest)
    if (!sheet.hiddenCols.has(col)) tx.setColWidth(sheetId, col, Math.min(MAX_COL_WIDTH, width));
}
