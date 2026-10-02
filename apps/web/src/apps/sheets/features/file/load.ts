import type { Workbook } from '../../shared/model/workbook';

/**
 * Reads the workbook at `path` for a window to open. Reading .xlsx and
 * .csv files arrives with file support; until then opening a file says so.
 */
export function loadWorkbook(path: string): Promise<Workbook> {
  return Promise.reject(new Error(`Sheets can’t read ${path} yet.`));
}
