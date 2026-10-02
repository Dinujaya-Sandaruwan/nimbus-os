import { MAX_COLS, rangeContains, type CellRef, type RangeRef } from '../../shared/model/address';
import { getCell, hasContent } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import type { Workbook } from '../../shared/model/workbook';

import { displayText, type CellWrite } from './cells';
import {
  convertField,
  DEFAULT_NUMBER_SETTINGS,
  GENERAL,
  type ColumnFormat,
  type NumberSettings,
} from './convert';
import { DEFAULT_DELIMITERS, splitDelimited, splitFixed, type Delimiters } from './split';

/** Everything the Convert Text to Columns Wizard settles across its three steps. */
export interface TextToColumnsOptions {
  /** Step 1: "Delimited" or "Fixed width". */
  kind: 'delimited' | 'fixed';
  delimiters: Delimiters;
  /** Fixed width's break lines, as character positions. */
  breaks: number[];
  /** Step 3: each field column's data format; columns past the end are General. */
  formats: ColumnFormat[];
  /** The top-left cell the columns go to; the source's top cell by default. */
  destination: CellRef;
  numbers: NumberSettings;
}

/** What Excel says when the selection is more than one column wide. */
export const ONE_COLUMN_MESSAGE =
  'Microsoft Excel can convert only one column at a time. The range can be many rows tall but no more than one column wide. Try again by selecting cells in one column only.';

/** What Excel asks before Text to Columns writes over cells that hold something. */
export const REPLACE_PROMPT = "There's already data here. Do you want to replace it?";

/** The wizard's starting settings for a source column. */
export function defaultTextToColumns(source: RangeRef): TextToColumnsOptions {
  return {
    kind: 'delimited',
    delimiters: { ...DEFAULT_DELIMITERS },
    breaks: [],
    formats: [],
    destination: { row: source.top, col: source.left },
    numbers: { ...DEFAULT_NUMBER_SETTINGS },
  };
}

/** Each source row's text, as its cell shows it. */
export function sourceLines(workbook: Workbook, sheet: Sheet, source: RangeRef): string[] {
  const lines: string[] = [];
  for (let row = source.top; row <= source.bottom; row++)
    lines.push(displayText(workbook, sheet, row, source.left));
  return lines;
}

/** One line cut into fields by the wizard's step 2 settings. */
export function splitLine(line: string, options: TextToColumnsOptions): string[] {
  return options.kind === 'delimited'
    ? splitDelimited(line, options.delimiters)
    : splitFixed(line, options.breaks);
}

/** The data preview's rows: each line cut into fields, padded to the widest. */
export function previewFields(lines: readonly string[], options: TextToColumnsOptions): string[][] {
  const rows = lines.map((line) => splitLine(line, options));
  const width = Math.max(1, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array<string>(width - row.length).fill('')]);
}

/** The format of field column `index`. */
export function formatAt(options: TextToColumnsOptions, index: number): ColumnFormat {
  return options.formats[index] ?? GENERAL;
}

export interface TextToColumnsResult {
  writes: CellWrite[];
  /** Some cell written, other than the source's, holds something: ask REPLACE_PROMPT first. */
  replaces: boolean;
}

/**
 * Data > Text to Columns on a one-column `source`: each row's text cut
 * into fields and converted by its column's format, laid out from the
 * destination with skipped columns left out. Rows with no text are left
 * alone; fields past the sheet's last column are dropped.
 */
export function textToColumns(
  workbook: Workbook,
  sheet: Sheet,
  source: RangeRef,
  options: TextToColumnsOptions,
): TextToColumnsResult {
  const writes: CellWrite[] = [];
  let replaces = false;
  const dateSystem = workbook.date1904 ? 1904 : 1900;
  const lines = sourceLines(workbook, sheet, source);
  lines.forEach((line, offset) => {
    if (line === '') return;
    const row = options.destination.row + offset;
    let col = options.destination.col;
    splitLine(line, options).forEach((field, index) => {
      const format = formatAt(options, index);
      if (format.kind === 'skip' || col >= MAX_COLS) return;
      const converted = convertField(field, format, { numbers: options.numbers, dateSystem });
      writes.push({ row, col, ...converted });
      if (!rangeContains(source, row, col) && hasContent(getCell(sheet, row, col))) replaces = true;
      col++;
    });
  });
  return { writes, replaces };
}
