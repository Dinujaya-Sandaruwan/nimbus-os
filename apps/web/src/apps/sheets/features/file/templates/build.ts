import { parseA1 } from '../../../shared/model/address';
import { putCell } from '../../../shared/model/cells';
import { charsToPx, createSheet, pointsToPx, type Sheet } from '../../../shared/model/sheet';
import { DEFAULT_STYLE, styleId, type CellStyle } from '../../../shared/model/styles';
import { createWorkbook, type Workbook } from '../../../shared/model/workbook';

/**
 * Writes a template's workbook cell by cell, as the templates read best:
 * `set('B4', 'Income', bold)`, `set('C9', '=SUM(C5:C8)', money)`.
 */

export type Look = Partial<CellStyle>;

/** A cell's content: a constant, or a formula starting with `=`. */
export type Content = string | number | boolean | null;

export class TemplateBook {
  readonly workbook: Workbook = createWorkbook();
  private sheet: Sheet;

  constructor(sheetName: string) {
    const first = this.workbook.sheets[0];
    if (!first) throw new Error('A new workbook has a sheet');
    this.sheet = first;
    this.sheet.name = sheetName;
  }

  /** Starts another sheet, which the following calls write to. */
  addSheet(name: string): this {
    const sheet = createSheet(this.workbook.nextSheetId++, name);
    this.workbook.sheets.push(sheet);
    this.sheet = sheet;
    return this;
  }

  set(ref: string, content: Content, ...looks: Look[]): this {
    const at = cellAt(ref);
    const style = looks.length
      ? styleId(this.workbook.styles, Object.assign({ ...DEFAULT_STYLE }, ...looks) as CellStyle)
      : undefined;
    const cell =
      typeof content === 'string' && content.startsWith('=')
        ? { formula: content.slice(1), value: null }
        : { value: content };
    putCell(this.sheet, at.row, at.col, style === undefined ? cell : { ...cell, style });
    return this;
  }

  /** Gives every cell of a range a look, keeping what they hold. */
  style(range: string, ...looks: Look[]): this {
    const area = rangeAt(range);
    for (let row = area.top; row <= area.bottom; row++)
      for (let col = area.left; col <= area.right; col++) {
        const value = this.sheet.cells.get(row)?.get(col);
        const id = styleId(
          this.workbook.styles,
          Object.assign({ ...DEFAULT_STYLE }, ...looks) as CellStyle,
        );
        putCell(this.sheet, row, col, { ...(value ?? { value: null }), style: id });
      }
    return this;
  }

  /** Column widths in characters, from `first` on. */
  widths(first: string, ...chars: number[]): this {
    const start = rangeAt(`${first}1`).left;
    chars.forEach((width, i) => this.sheet.colWidths.set(start + i, charsToPx(width)));
    return this;
  }

  /** A row's height in points; `row` counts from 1. */
  height(row: number, points: number): this {
    this.sheet.rowHeights.set(row - 1, pointsToPx(points));
    return this;
  }

  merge(range: string): this {
    const { top, left, bottom, right } = rangeAt(range);
    this.sheet.merges.push({ top, left, bottom, right });
    return this;
  }

  freeze(rows: number, cols = 0): this {
    this.sheet.freeze = { rows, cols };
    return this;
  }

  gridlines(show: boolean): this {
    this.sheet.showGridlines = show;
    return this;
  }

  /** The workbook, opening on its first sheet. */
  done(): Workbook {
    const first = this.workbook.sheets[0];
    if (first) this.workbook.activeSheet = first.id;
    return this.workbook;
  }
}

function rangeAt(text: string) {
  const ref = parseA1(text);
  if (!ref) throw new Error(`Not a reference: ${text}`);
  return ref;
}

function cellAt(text: string) {
  const ref = rangeAt(text);
  return { row: ref.top, col: ref.left };
}

// Looks the templates share, after Excel's own: Office theme colours and
// its number formats.
export const BOLD: Look = { bold: true };
export const TITLE: Look = { fontName: 'Calibri Light', fontSize: 24, fontColor: { theme: 3 } };
export const HEADING: Look = {
  bold: true,
  fontColor: { theme: 0 },
  fill: { pattern: 'solid', color: { theme: 4 } },
};
export const BAND: Look = { fill: { pattern: 'solid', color: { theme: 4, tint: 0.8 } } };
export const MONEY: Look = { numFmt: '_-$* #,##0.00_-;-$* #,##0.00_-;_-$* "-"??_-;_-@_-' };
export const WHOLE_MONEY: Look = { numFmt: '$#,##0' };
export const PERCENT: Look = { numFmt: '0.00%' };
export const DATE: Look = { numFmt: 'd mmm yyyy' };
export const RIGHT: Look = { hAlign: 'right' };
export const CENTER: Look = { hAlign: 'center' };
export const TOTAL: Look = {
  bold: true,
  borderTop: { style: 'thin', color: { theme: 4 } },
  borderBottom: { style: 'double', color: { theme: 4 } },
};
