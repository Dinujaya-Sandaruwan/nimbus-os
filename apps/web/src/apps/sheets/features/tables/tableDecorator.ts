import type { CellDecorator, CellLook } from '../../shared/grid/contracts';
import { rangeContains } from '../../shared/model/address';
import type { SheetsStore } from '../../shared/store/store';

import { resolveColor, tableCellFormat } from './styles';

/**
 * Draws tables' styles in the grid: each table's banding, header and
 * total row laid under its cells' own formatting, which wins where set.
 */
export function tableDecorator(store: SheetsStore): CellDecorator {
  return {
    look: ({ sheet, row, col, style }) => {
      const table = sheet.tables?.find((each) => rangeContains(each.range, row, col));
      if (!table) return null;
      const format = tableCellFormat(table, row, col);
      const { theme } = store.getState().engine.workbook;
      const look: CellLook = {};
      if (format.fill && !style.fill) look.fill = resolveColor(format.fill.color, theme);
      if (format.fontColor && style.fontColor === null)
        look.color = resolveColor(format.fontColor, theme);
      if (format.bold && !style.bold) look.bold = true;
      const borders: NonNullable<CellLook['borders']> = {};
      if (format.borderTop && !style.borderTop) borders.top = format.borderTop;
      if (format.borderBottom && !style.borderBottom) borders.bottom = format.borderBottom;
      if (format.borderLeft && !style.borderLeft) borders.left = format.borderLeft;
      if (format.borderRight && !style.borderRight) borders.right = format.borderRight;
      if (Object.keys(borders).length) look.borders = borders;
      return Object.keys(look).length ? look : null;
    },
  };
}
