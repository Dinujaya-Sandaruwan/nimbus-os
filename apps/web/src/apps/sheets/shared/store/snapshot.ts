import type { Cell } from '../model/cells';
import type { Sheet } from '../model/sheet';
import type { Workbook } from '../model/workbook';

/**
 * A copy of a sheet that shares nothing it could change with the original.
 * Cell values are shared as they are: numbers, text and logicals can't
 * change, and errors are frozen singletons that must stay `===` to
 * themselves (which `structuredClone` would break).
 */
export function cloneSheet(sheet: Sheet): Sheet {
  const cells = new Map<number, Map<number, Cell>>();
  for (const [row, cols] of sheet.cells) {
    const copy = new Map<number, Cell>();
    for (const [col, cell] of cols)
      copy.set(col, {
        ...cell,
        ...(cell.spill && { spill: { ...cell.spill } }),
        ...(cell.spillFrom && { spillFrom: { ...cell.spillFrom } }),
      });
    cells.set(row, copy);
  }
  return {
    ...sheet,
    cells,
    colWidths: new Map(sheet.colWidths),
    rowHeights: new Map(sheet.rowHeights),
    hiddenRows: new Set(sheet.hiddenRows),
    hiddenCols: new Set(sheet.hiddenCols),
    colStyles: new Map(sheet.colStyles),
    rowStyles: new Map(sheet.rowStyles),
    merges: sheet.merges.map((merge) => ({ ...merge })),
    tabColor:
      typeof sheet.tabColor === 'object' && sheet.tabColor ? { ...sheet.tabColor } : sheet.tabColor,
    freeze: sheet.freeze && { ...sheet.freeze },
  };
}

/**
 * A copy of a workbook to restore later, as undoing a structural change
 * does. The style table is shared, not copied: it only ever grows, so ids
 * in the copy stay valid.
 */
export function cloneWorkbook(workbook: Workbook): Workbook {
  return {
    ...workbook,
    sheets: workbook.sheets.map(cloneSheet),
    names: workbook.names.map((name) => ({ ...name })),
    calc: { ...workbook.calc },
  };
}
