/**
 * A1 addresses as Excel spells them. Rows and columns are 0-based
 * throughout Sheets: row 0 is "1", column 0 is "A", and the last cell of a
 * sheet is XFD1048576 at row 1048575, column 16383.
 */

/** Rows in a worksheet, as in Excel 2007 and later. */
export const MAX_ROWS = 1048576;
/** Columns in a worksheet, A to XFD. */
export const MAX_COLS = 16384;

/** One cell of a sheet, 0-based. */
export interface CellRef {
  row: number;
  col: number;
}

/** A rectangle of cells, 0-based and inclusive at both ends. */
export interface RangeRef {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

/**
 * A reference as written in a formula or the Name Box, with the `$` flags
 * that say which parts stay put when it is copied. `kind` says how it is
 * spelt: one cell (`B2`), an area (`B2:C5`), whole columns (`B:C`) or whole
 * rows (`2:5`). Whole columns span every row, whole rows every column.
 */
export interface A1Ref extends RangeRef {
  kind: 'cell' | 'area' | 'cols' | 'rows';
  topAbs: boolean;
  leftAbs: boolean;
  bottomAbs: boolean;
  rightAbs: boolean;
}

/** A reference with the sheet or sheets (`Sheet1:Sheet3!A1`) it names, if any. */
export interface SheetA1Ref {
  sheet?: string;
  /** The last sheet of a 3D reference. */
  sheetEnd?: string;
  ref: A1Ref;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The letters of a 0-based column: 0 is A, 26 is AA, 16383 is XFD. */
export function columnName(col: number): string {
  let name = '';
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = LETTERS.charAt((n - 1) % 26) + name;
  return name;
}

/** The 0-based column `letters` name, in any case, or -1 past XFD or when not letters. */
export function columnIndex(letters: string): number {
  if (!/^[A-Za-z]{1,3}$/.test(letters)) return -1;
  let col = 0;
  for (const ch of letters.toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
  return col <= MAX_COLS ? col - 1 : -1;
}

/** `B2` for row 1, column 1. */
export function cellName(row: number, col: number): string {
  return `${columnName(col)}${row + 1}`;
}

export function isValidCell(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < MAX_ROWS &&
    col >= 0 &&
    col < MAX_COLS
  );
}

const CELL_PART = /^(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})$/;
const COL_PART = /^(\$?)([A-Za-z]{1,3})$/;
const ROW_PART = /^(\$?)(\d{1,7})$/;

interface Part {
  row?: number;
  col?: number;
  rowAbs: boolean;
  colAbs: boolean;
}

function readPart(text: string): Part | undefined {
  let m = CELL_PART.exec(text);
  if (m) {
    const col = columnIndex(m[2] ?? '');
    const row = Number(m[4]) - 1;
    if (col < 0 || row < 0 || row >= MAX_ROWS) return undefined;
    return { row, col, colAbs: m[1] === '$', rowAbs: m[3] === '$' };
  }
  m = COL_PART.exec(text);
  if (m) {
    const col = columnIndex(m[2] ?? '');
    return col < 0 ? undefined : { col, colAbs: m[1] === '$', rowAbs: false };
  }
  m = ROW_PART.exec(text);
  if (m) {
    const row = Number(m[2]) - 1;
    return row < 0 || row >= MAX_ROWS ? undefined : { row, rowAbs: m[1] === '$', colAbs: false };
  }
  return undefined;
}

/**
 * Reads a reference without a sheet: `A1`, `$B$2`, `A1:C3`, `C3:A1`
 * (normalised to A1:C3, keeping each corner's `$`), `A:C` or `3:5`.
 * Undefined when it isn't one or lies off the sheet.
 */
export function parseA1(text: string): A1Ref | undefined {
  const colon = text.indexOf(':');
  if (colon < 0) {
    const p = readPart(text);
    if (p?.row === undefined || p.col === undefined) return undefined;
    return {
      kind: 'cell',
      top: p.row,
      bottom: p.row,
      left: p.col,
      right: p.col,
      topAbs: p.rowAbs,
      bottomAbs: p.rowAbs,
      leftAbs: p.colAbs,
      rightAbs: p.colAbs,
    };
  }
  const a = readPart(text.slice(0, colon));
  const b = readPart(text.slice(colon + 1));
  if (!a || !b) return undefined;
  if (a.row !== undefined && a.col !== undefined && b.row !== undefined && b.col !== undefined)
    return areaRef(a.row, a.col, b.row, b.col, a, b, 'area');
  if (a.row === undefined && b.row === undefined && a.col !== undefined && b.col !== undefined)
    return areaRef(0, a.col, MAX_ROWS - 1, b.col, a, b, 'cols');
  if (a.col === undefined && b.col === undefined && a.row !== undefined && b.row !== undefined)
    return areaRef(a.row, 0, b.row, MAX_COLS - 1, a, b, 'rows');
  return undefined;
}

function areaRef(
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  a: Part,
  b: Part,
  kind: A1Ref['kind'],
): A1Ref {
  const [top, topAbs, bottom, bottomAbs] =
    r1 <= r2 ? [r1, a.rowAbs, r2, b.rowAbs] : [r2, b.rowAbs, r1, a.rowAbs];
  const [left, leftAbs, right, rightAbs] =
    c1 <= c2 ? [c1, a.colAbs, c2, b.colAbs] : [c2, b.colAbs, c1, a.colAbs];
  return { kind, top, left, bottom, right, topAbs, leftAbs, bottomAbs, rightAbs };
}

/** Spells a reference back as A1 text, `$` signs included. */
export function formatA1(ref: A1Ref): string {
  const col = (c: number, abs: boolean) => (abs ? '$' : '') + columnName(c);
  const row = (r: number, abs: boolean) => (abs ? '$' : '') + String(r + 1);
  switch (ref.kind) {
    case 'cols':
      return `${col(ref.left, ref.leftAbs)}:${col(ref.right, ref.rightAbs)}`;
    case 'rows':
      return `${row(ref.top, ref.topAbs)}:${row(ref.bottom, ref.bottomAbs)}`;
    case 'cell':
      return col(ref.left, ref.leftAbs) + row(ref.top, ref.topAbs);
    case 'area':
      return (
        col(ref.left, ref.leftAbs) +
        row(ref.top, ref.topAbs) +
        ':' +
        col(ref.right, ref.rightAbs) +
        row(ref.bottom, ref.bottomAbs)
      );
  }
}

/** A plain reference to `range`: one cell, or an area, with no `$` signs. */
export function rangeToA1(range: RangeRef, absolute = false): string {
  const kind =
    range.top === 0 &&
    range.bottom === MAX_ROWS - 1 &&
    range.left === 0 &&
    range.right === MAX_COLS - 1
      ? 'area'
      : range.top === 0 && range.bottom === MAX_ROWS - 1
        ? 'cols'
        : range.left === 0 && range.right === MAX_COLS - 1
          ? 'rows'
          : range.top === range.bottom && range.left === range.right
            ? 'cell'
            : 'area';
  return formatA1({
    ...range,
    kind,
    topAbs: absolute,
    leftAbs: absolute,
    bottomAbs: absolute,
    rightAbs: absolute,
  });
}

// Unquoted sheet names: a letter, underscore or backslash, then letters,
// digits, underscores and periods. Anything else needs quotes, as do names
// that would read as a cell (A1) or an R1C1 reference (R1C1, R, C).
const BARE_SHEET = /^[A-Za-z_\\¡-￿][\w.¡-￿]*$/;
const R1C1_LIKE = /^(R\d*C\d*|R\d*|C\d*)$/i;

/** Whether a sheet name must be quoted in a reference, as `'My Sheet'!A1`. */
export function sheetNeedsQuotes(name: string): boolean {
  if (!BARE_SHEET.test(name)) return true;
  if (/^[A-Za-z]{1,3}\d+$/.test(name) && parseA1(name)) return true;
  return R1C1_LIKE.test(name) || /^(TRUE|FALSE)$/i.test(name);
}

/** The sheet prefix for a reference: `Sheet1!`, `'My Sheet'!` or `'It''s'!`. */
export function sheetPrefix(sheet: string, sheetEnd?: string): string {
  const text = sheetEnd === undefined ? sheet : `${sheet}:${sheetEnd}`;
  const quote = sheetNeedsQuotes(sheet) || (sheetEnd !== undefined && sheetNeedsQuotes(sheetEnd));
  return quote ? `'${text.replace(/'/g, "''")}'!` : `${text}!`;
}

/**
 * Reads a reference that may name its sheet: `Sheet1!A1`, `'My Sheet'!A1:B2`,
 * `'It''s'!C:C` or `Sheet1:Sheet3!A1`, as well as the plain forms
 * `parseA1` reads.
 */
export function parseSheetA1(text: string): SheetA1Ref | undefined {
  const bang = text.lastIndexOf('!');
  if (bang < 0) {
    const ref = parseA1(text);
    return ref && { ref };
  }
  const ref = parseA1(text.slice(bang + 1));
  if (!ref) return undefined;
  let prefix = text.slice(0, bang);
  if (prefix.startsWith("'")) {
    if (!prefix.endsWith("'") || prefix.length < 3) return undefined;
    const inner = prefix.slice(1, -1);
    if (inner.replace(/''/g, '').includes("'")) return undefined;
    prefix = inner.replace(/''/g, "'");
  } else if (!/^[A-Za-z_\\¡-￿][\w.¡-￿]*(:[A-Za-z_\\¡-￿][\w.¡-￿]*)?$/.test(prefix)) {
    return undefined;
  }
  const [sheet, sheetEnd, ...rest] = prefix.split(':');
  if (!sheet || rest.length) return undefined;
  return sheetEnd === undefined ? { sheet, ref } : { sheet, sheetEnd, ref };
}

/** Spells a reference with its sheet prefix, if it has one. */
export function formatSheetA1(ref: SheetA1Ref): string {
  return (ref.sheet === undefined ? '' : sheetPrefix(ref.sheet, ref.sheetEnd)) + formatA1(ref.ref);
}

// ---- Ranges ----

/** The range of one cell. */
export function cellRange(row: number, col: number): RangeRef {
  return { top: row, left: col, bottom: row, right: col };
}

export function rangeContains(range: RangeRef, row: number, col: number): boolean {
  return row >= range.top && row <= range.bottom && col >= range.left && col <= range.right;
}

/** Whether `inner` lies wholly inside `outer`. */
export function rangeWithin(inner: RangeRef, outer: RangeRef): boolean {
  return (
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom &&
    inner.left >= outer.left &&
    inner.right <= outer.right
  );
}

export function rangesOverlap(a: RangeRef, b: RangeRef): boolean {
  return a.top <= b.bottom && b.top <= a.bottom && a.left <= b.right && b.left <= a.right;
}

/** The cells two ranges share, or undefined when they don't meet. */
export function intersect(a: RangeRef, b: RangeRef): RangeRef | undefined {
  if (!rangesOverlap(a, b)) return undefined;
  return {
    top: Math.max(a.top, b.top),
    left: Math.max(a.left, b.left),
    bottom: Math.min(a.bottom, b.bottom),
    right: Math.min(a.right, b.right),
  };
}

/** The smallest range holding both. */
export function boundingRange(a: RangeRef, b: RangeRef): RangeRef {
  return {
    top: Math.min(a.top, b.top),
    left: Math.min(a.left, b.left),
    bottom: Math.max(a.bottom, b.bottom),
    right: Math.max(a.right, b.right),
  };
}

export function rangeRows(range: RangeRef): number {
  return range.bottom - range.top + 1;
}

export function rangeCols(range: RangeRef): number {
  return range.right - range.left + 1;
}

export function rangeSize(range: RangeRef): number {
  return rangeRows(range) * rangeCols(range);
}

export function sameRange(a: RangeRef, b: RangeRef): boolean {
  return a.top === b.top && a.left === b.left && a.bottom === b.bottom && a.right === b.right;
}

/**
 * Visits every cell of `range` row by row, stopping early when `visit`
 * returns false. Meant for small ranges: a whole column is a million cells,
 * so code that only cares about cells holding something should walk the
 * sheet's cells instead (`forEachCellIn` in cells.ts).
 */
export function forEachInRange(
  range: RangeRef,
  visit: (row: number, col: number) => unknown,
): void {
  for (let row = range.top; row <= range.bottom; row++)
    for (let col = range.left; col <= range.right; col++) if (visit(row, col) === false) return;
}
