import { parseFormula } from '../../shared/engine/parser';
import { printFormula } from '../../shared/engine/printer';
import { parseInput, type ParseInputOptions } from '../../shared/format/parseInput';
import { MAX_COLS, MAX_ROWS } from '../../shared/model/address';
import { putCell, type Cell } from '../../shared/model/cells';
import { createSheet, isValidSheetName } from '../../shared/model/sheet';
import { DEFAULT_STYLE, styleId } from '../../shared/model/styles';
import { cellError } from '../../shared/model/values';
import { createWorkbook, type Workbook } from '../../shared/model/workbook';

import { detectDelimiter, parseRows, stripBom } from './parse';

export interface ReadCsvOptions {
  /** The field delimiter; detected from the text when left out (a `.tsv` file's is a tab). */
  delimiter?: string;
  /** Today's year, which dates typed without one fall in; the clock's otherwise. */
  today?: ParseInputOptions['today'];
}

/** A workbook read from a delimited file, and whether its formulas need calculating. */
export interface OpenedCsv {
  workbook: Workbook;
  /** Some fields were formulas: call `engine.calculateFull()` once an Engine has the workbook. */
  recalculate: boolean;
}

/** A sheet name from a file name: its extension dropped and characters Excel refuses replaced. */
export function sheetNameFor(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '');
  const name = base
    .replace(/[:\\/?*[\]]/g, '_')
    .slice(0, 31)
    .replace(/^'+|'+$/g, '');
  return isValidSheetName(name) ? name : 'Sheet1';
}

/** A formula as the model keeps it, without `=`; one the parser can't read stays as typed. */
function formulaCell(text: string): Cell {
  const source = text.slice(1);
  const parsed = parseFormula(source);
  return parsed.ok
    ? { formula: printFormula(parsed.ast), value: null }
    : { formula: source, value: cellError('#NAME?') };
}

/**
 * A comma, tab or otherwise delimited file (`.csv`, `.tsv`, `.txt`) as a
 * one-sheet workbook named after the file, as Excel opens one: each field
 * is read as if typed into its cell, so numbers, dates, percentages and
 * logicals become values with a format to match, and fields starting with
 * `=` become formulas. A byte order mark is skipped; rows and columns past
 * the sheet's edge are dropped.
 */
export function readCsv(text: string, fileName: string, options: ReadCsvOptions = {}): OpenedCsv {
  const body = stripBom(text);
  const delimiter = options.delimiter ?? (/\.tsv$/i.test(fileName) ? '\t' : detectDelimiter(body));
  const workbook = createWorkbook();
  // A new workbook's one sheet, renamed.
  const sheet = createSheet(1, sheetNameFor(fileName));
  workbook.sheets = [sheet];
  let recalculate = false;
  const formats = new Map<string, number>();
  parseRows(body, delimiter)
    .slice(0, MAX_ROWS)
    .forEach((fields, row) => {
      fields.slice(0, MAX_COLS).forEach((field, col) => {
        const input = parseInput(field, { today: options.today });
        if ('formula' in input) {
          putCell(sheet, row, col, formulaCell(input.formula));
          recalculate = true;
          return;
        }
        if (input.value === null) return;
        const cell: Cell = { value: input.value };
        if (input.format !== undefined) {
          let style = formats.get(input.format);
          if (style === undefined) {
            style = styleId(workbook.styles, { ...DEFAULT_STYLE, numFmt: input.format });
            formats.set(input.format, style);
          }
          cell.style = style;
        }
        putCell(sheet, row, col, cell);
      });
    });
  return { workbook, recalculate };
}
