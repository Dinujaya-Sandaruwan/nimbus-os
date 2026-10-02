import type { Table } from '../../shared/model/table';
import { isCellError, type CellValue } from '../../shared/model/values';
import { isValidName, type Workbook } from '../../shared/model/workbook';

/** Every table in a workbook. */
export function allTables(workbook: Workbook): Table[] {
  return workbook.sheets.flatMap((sheet) => sheet.tables ?? []);
}

/** Whether a table or defined name other than `except` is called `name`, ignoring case. */
function nameTaken(workbook: Workbook, name: string, except?: Table): boolean {
  const key = name.toUpperCase();
  return (
    allTables(workbook).some((table) => table !== except && table.name.toUpperCase() === key) ||
    workbook.names.some((entry) => entry.name.toUpperCase() === key)
  );
}

/** The first of Table1, Table2… that no table or defined name uses, as Excel names a new table. */
export function uniqueTableName(workbook: Workbook, base = 'Table'): string {
  for (let n = 1; ; n++) {
    const name = `${base}${String(n)}`;
    if (!nameTaken(workbook, name)) return name;
  }
}

/**
 * Why Table Design's Table Name box can't take `name` for `table`, in
 * Excel's words, or undefined when it can.
 */
export function tableNameError(
  workbook: Workbook,
  name: string,
  table?: Table,
): string | undefined {
  if (!isValidName(name)) return 'The name that you entered is not valid.';
  if (nameTaken(workbook, name, table))
    return 'The name that you entered already exists. Enter a unique name.';
  return undefined;
}

/** A header cell's value as the column name Excel takes from it; '' for a blank. */
export function headerText(value: CellValue): string {
  if (value === null) return '';
  if (isCellError(value)) return value.error;
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

/**
 * Column names from header texts as Excel makes them: a blank becomes
 * Column1, Column2… by its place, and a repeat gets a number (Region,
 * Region2), ignoring case. `taken` holds names already in use.
 */
export function uniqueHeaders(texts: readonly string[], taken: readonly string[] = []): string[] {
  const used = new Set(taken.map((name) => name.toUpperCase()));
  return texts.map((text, i) => {
    const base = text === '' ? `Column${String(i + 1)}` : text;
    let name = base;
    for (let n = 2; used.has(name.toUpperCase()); n++) name = `${base}${String(n)}`;
    used.add(name.toUpperCase());
    return name;
  });
}

/**
 * The name a column gets when its header is typed as `text`: unique
 * among the table's other columns, as Excel renames a repeat.
 */
export function editedHeader(table: Table, index: number, text: string): string {
  const others = table.columns.filter((_, i) => i !== index).map((column) => column.name);
  const blank = text === '' ? `Column${String(index + 1)}` : text;
  return uniqueHeaders([blank], others)[0] ?? blank;
}

/** The next unused Column1, Column2… among a table's names, for a column added to it. */
export function newColumnName(names: readonly string[]): string {
  const used = new Set(names.map((name) => name.toUpperCase()));
  for (let n = 1; ; n++) {
    const name = `Column${String(n)}`;
    if (!used.has(name.toUpperCase())) return name;
  }
}
