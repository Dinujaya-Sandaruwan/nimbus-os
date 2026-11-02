import { parseSheetA1 } from '../../shared/model/address';
import type { PivotSource } from '../../shared/model/pivot';

/** Where Create PivotTable puts a table on an existing sheet. */
export interface PivotPlace {
  sheet: string;
  row: number;
  col: number;
}

export const INVALID_DESTINATION = 'The PivotTable report destination reference isn’t valid.';

const tableName = (text: string) => text.replace(/\[#All\]$/i, '');

/**
 * Reads Create PivotTable's Table/Range box: a table's name (`Sales`,
 * `Sales[#All]`) or a range (`Sheet1!$A$1:$D$20`; the active sheet's when
 * no sheet is named). Undefined when it names neither.
 */
export function parseSourceText(
  text: string,
  sheet: string,
  tables: readonly string[],
): PivotSource | undefined {
  const trimmed = text.trim();
  const table = tables.find((name) => name.toLowerCase() === tableName(trimmed).toLowerCase());
  if (table) return { type: 'table', name: table };
  const parsed = parseSheetA1(trimmed);
  if (!parsed || parsed.sheetEnd !== undefined) return undefined;
  const { top, left, bottom, right } = parsed.ref;
  return { type: 'range', sheet: parsed.sheet ?? sheet, range: { top, left, bottom, right } };
}

/** Reads the Location box: its top-left cell, on the sheet it names or the active one. */
export function parseLocationText(text: string, sheet: string): PivotPlace | undefined {
  const parsed = parseSheetA1(text.trim());
  if (!parsed || parsed.sheetEnd !== undefined) return undefined;
  return { sheet: parsed.sheet ?? sheet, row: parsed.ref.top, col: parsed.ref.left };
}
