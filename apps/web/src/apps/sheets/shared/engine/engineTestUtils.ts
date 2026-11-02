import { cellName, parseA1, parseSheetA1 } from '../model/address';
import { addSheet, createWorkbook } from '../model/workbook';
import type { CellValue } from '../model/values';

import { Engine, type CellAddress, type Changes, type EngineOptions } from './engine';

/**
 * For tests: an engine over a workbook of Sheet1 and Sheet2 (ids 1 and 2),
 * with helpers that take A1 text, as `set('B2', '=A1*2')`.
 */
export function setupEngine(options: EngineOptions = {}) {
  const workbook = createWorkbook();
  addSheet(workbook, 'Sheet2');
  const engine = new Engine(workbook, { now: () => 0, ...options });
  const at = (a1: string): CellAddress => {
    const ref = parseSheetA1(a1);
    const sheetId =
      ref?.sheet === undefined ? 1 : workbook.sheets.find((s) => s.name === ref.sheet)?.id;
    if (!ref || sheetId === undefined) throw new Error(`Bad address ${a1}`);
    return { sheetId, row: ref.ref.top, col: ref.ref.left };
  };
  const set = (a1: string, input: CellValue): Changes => {
    const { sheetId, row, col } = at(a1);
    return typeof input === 'string' && input.startsWith('=')
      ? engine.setCell(sheetId, row, col, { formula: input })
      : engine.setCell(sheetId, row, col, input);
  };
  const get = (a1: string): CellValue => {
    const { sheetId, row, col } = at(a1);
    return engine.getValue(sheetId, row, col);
  };
  const range = (a1: string) => {
    const ref = parseA1(a1);
    if (!ref) throw new Error(`Bad range ${a1}`);
    return ref;
  };
  return { engine, workbook, at, set, get, range };
}

/** For tests: a change list as sorted A1 names (`Sheet2!A1` off the first sheet). */
export function changedNames(changes: Changes): string[] {
  return changes.cells
    .map(({ sheetId, row, col }) =>
      sheetId === 1 ? cellName(row, col) : `Sheet${String(sheetId)}!${cellName(row, col)}`,
    )
    .sort();
}
