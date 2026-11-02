/** The row header's width for the last row showing, as Excel widens it for longer numbers. */
export function rowHeaderWidth(lastRow: number, scale: number): number {
  const digits = Math.max(3, String(lastRow + 1).length);
  return Math.max(14, Math.round((digits * 7 + 6) * Math.max(scale, 0.4)));
}

/** The column header's height. */
export const columnHeaderHeight = (scale: number): number =>
  Math.max(10, Math.round(20 * Math.max(scale, 0.4)));
