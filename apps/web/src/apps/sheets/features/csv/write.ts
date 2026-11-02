import { formatValue } from '../../shared/format/numberFormat';
import { getCell, hasContent } from '../../shared/model/cells';
import { getStyle } from '../../shared/model/styles';
import { sheetById, type Workbook } from '../../shared/model/workbook';

import { quoteField } from './parse';

export interface WriteCsvOptions {
  /** The sheet to save; the active one when left out. */
  sheetId?: number;
  /** `,` unless given (a tab for `.tsv`). */
  delimiter?: string;
  /** Start with a byte order mark, so Excel reads the text as UTF-8. On unless false. */
  bom?: boolean;
}

/**
 * One sheet as delimited text, as Excel saves CSV (UTF-8): each value as
 * its number format shows it, formulas as their values, from A1 to the
 * last row and column with something in them, every row as wide as the
 * widest. Rows end with CRLF. Only values are kept: formats, formulas and
 * every other sheet are lost, as the file can't hold them.
 */
export function writeCsv(workbook: Workbook, options: WriteCsvOptions = {}): string {
  const delimiter = options.delimiter ?? ',';
  const sheet = sheetById(workbook, options.sheetId ?? workbook.activeSheet) ?? workbook.sheets[0];
  const lines: string[] = [];
  if (sheet) {
    let bottom = -1;
    let right = -1;
    for (const [row, cols] of sheet.cells)
      for (const [col, cell] of cols)
        if (hasContent(cell)) {
          bottom = Math.max(bottom, row);
          right = Math.max(right, col);
        }
    const dateSystem = workbook.date1904 ? 1904 : 1900;
    for (let row = 0; row <= bottom; row++) {
      const fields: string[] = [];
      for (let col = 0; col <= right; col++) {
        const cell = getCell(sheet, row, col);
        const style = cell?.style ?? sheet.rowStyles.get(row) ?? sheet.colStyles.get(col);
        const text = cell
          ? formatValue(cell.value, getStyle(workbook.styles, style).numFmt, { dateSystem }).text
          : '';
        fields.push(quoteField(text, delimiter));
      }
      lines.push(fields.join(delimiter));
    }
  }
  const body = lines.map((line) => `${line}\r\n`).join('');
  return (options.bom === false ? '' : '﻿') + body;
}
