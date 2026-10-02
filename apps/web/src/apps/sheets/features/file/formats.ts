import type { FileEntry } from '@/system/fs';

import type { Workbook } from '../../shared/model/workbook';

/**
 * The kinds of file Sheets opens and saves, and how a workbook is read
 * from and written to each. The app hands the readers and writers over
 * (features/xlsx and features/csv), so this feature needn't know the
 * formats themselves.
 */

/** A workbook read from a file, and whether it must be calculated before it shows. */
export interface OpenedFile {
  workbook: Workbook;
  recalculate: boolean;
}

export interface WorkbookFormats {
  /** An Excel workbook's bytes; rejects, saying why, when the file is damaged. */
  readXlsx: (bytes: Uint8Array) => Promise<OpenedFile>;
  /** Comma or tab separated text, the delimiter told by the name or worked out. */
  readText: (text: string, fileName: string) => OpenedFile;
  writeXlsx: (workbook: Workbook) => Uint8Array;
  /** One sheet's values as delimited text. */
  writeText: (workbook: Workbook, sheetId: number, delimiter: string) => string;
  /** Whether an error says the file's content is damaged, rather than something else failing. */
  isDamaged: (error: unknown) => boolean;
}

/** What Save As offers, as Excel's "Save as type" lists them. */
export type SaveKind = 'xlsx' | 'csv' | 'tsv';

export const SAVE_KINDS: readonly { kind: SaveKind; label: string }[] = [
  { kind: 'xlsx', label: 'Excel Workbook (*.xlsx)' },
  { kind: 'csv', label: 'CSV UTF-8 (Comma delimited) (*.csv)' },
  { kind: 'tsv', label: 'Text (Tab delimited) (*.tsv)' },
];

export const extensionOf = (name: string): string =>
  /\.([^./]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';

/** Excel's own workbook files; `.xltx` is a template, which opens as a new workbook. */
const EXCEL = new Set(['xlsx', 'xlsm', 'xltx']);
const TEXT = new Set(['csv', 'tsv', 'txt']);

export const isExcelFile = (name: string): boolean => EXCEL.has(extensionOf(name));
export const isTextFile = (name: string): boolean => TEXT.has(extensionOf(name));
export const isTemplate = (name: string): boolean => extensionOf(name) === 'xltx';

/** The kind a file is saved as again by Save: its own, or a workbook for anything else. */
export function saveKindOf(name: string): SaveKind | null {
  const ext = extensionOf(name);
  if (ext === 'xlsx' || ext === 'csv' || ext === 'tsv') return ext;
  return null;
}

/** What the Open panel offers: folders to browse, workbooks and text files. */
export const openable = (entry: FileEntry): boolean =>
  entry.type === 'directory' || isExcelFile(entry.name) || isTextFile(entry.name);

/** `name` with the extension a kind is saved with, in place of its own. */
export function withExtension(name: string, kind: SaveKind): string {
  if (extensionOf(name) === kind) return name;
  return `${name.replace(/\.[^./]+$/, '')}.${kind}`;
}

/** Whether saving as `kind` keeps only the active sheet's values, as Excel warns. */
export const losesFeatures = (kind: SaveKind): boolean => kind !== 'xlsx';
