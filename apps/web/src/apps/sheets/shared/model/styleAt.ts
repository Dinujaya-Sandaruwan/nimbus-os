import { getCell, isEmptyCell, putCell, removeCell } from './cells';
import type { Sheet } from './sheet';

/**
 * The style id a cell draws with: its own, else its row's, else its
 * column's, as Excel layers them; 0 (Normal) when none has one.
 */
export function styleIdAt(sheet: Sheet, row: number, col: number): number {
  return (
    getCell(sheet, row, col)?.style ?? sheet.rowStyles.get(row) ?? sheet.colStyles.get(col) ?? 0
  );
}

/**
 * Gives a cell style `id`, storing the cell if it held nothing and
 * dropping it again when it holds nothing and its style is just the one
 * it would take from its row or column anyway.
 */
export function setStyleIdAt(sheet: Sheet, row: number, col: number, id: number): void {
  const inherited = sheet.rowStyles.get(row) ?? sheet.colStyles.get(col) ?? 0;
  const cell = getCell(sheet, row, col);
  if (id === inherited) {
    if (!cell) return;
    delete cell.style;
    if (isEmptyCell(cell)) removeCell(sheet, row, col);
  } else if (cell) cell.style = id;
  else putCell(sheet, row, col, { value: null, style: id });
}
