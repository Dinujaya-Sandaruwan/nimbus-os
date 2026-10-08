import { fs } from '@/system/fs';
import { basename, join } from '@/system/fs/paths';

import {
  isExcelFile,
  isTemplate,
  isTextFile,
  type OpenedFile,
  type WorkbookFormats,
} from './formats';
import { useRecentFiles } from './recent';

/**
 * Reading workbooks from files: Excel workbooks and templates, and comma
 * and tab separated text, which open as a workbook of one sheet.
 */

const MAX_BYTES = 128 * 1024 * 1024;

/**
 * Why a file couldn't be opened, in Excel's words: `title` heads the
 * message, as "We found a problem with some content in ‘Sales.xlsx’."
 */
export class OpenProblem extends Error {
  constructor(
    readonly title: string,
    message: string,
  ) {
    super(message);
    this.name = 'OpenProblem';
  }
}

/** Where a workbook is saved when it has never been. */
export const documentsFolder = (): string => join(fs.home(), 'Documents');

const wrongFormat = (name: string) =>
  new OpenProblem(
    `Sheets cannot open the file ‘${name}’.`,
    'The file format or file extension is not valid. Verify that the file has not been corrupted and that the file extension matches the format of the file.',
  );

/** A workbook read from a file's bytes, told apart by its `name`. */
export async function readWorkbook(
  bytes: Uint8Array,
  name: string,
  formats: WorkbookFormats,
): Promise<OpenedFile> {
  if (!isExcelFile(name) && !isTextFile(name)) throw wrongFormat(name);
  if (isTextFile(name)) return formats.readText(new TextDecoder().decode(bytes), name);
  try {
    return await formats.readXlsx(bytes);
  } catch (error) {
    if (!formats.isDamaged(error)) throw error;
    throw new OpenProblem(
      `We found a problem with some content in ‘${name}’.`,
      `${error instanceof Error ? error.message : String(error)} Sheets couldn’t recover it.`,
    );
  }
}

/** A workbook opened from `path`, the file then heading the Recent list. */
export async function loadWorkbook(path: string, formats: WorkbookFormats): Promise<OpenedFile> {
  const name = basename(path);
  const entry = await fs.stat(path);
  if (!entry)
    throw new OpenProblem(
      `Sorry, we couldn’t find ‘${name}’.`,
      'Is it possible it was moved, renamed or deleted?',
    );
  if (!isExcelFile(name) && !isTextFile(name)) throw wrongFormat(name);
  if (entry.size > MAX_BYTES)
    throw new OpenProblem(`‘${name}’ is too large to open.`, 'Sheets opens files of up to 128 MB.');
  const opened = await readWorkbook(await fs.read(path), name, formats);
  // A template opens as a new workbook, so saving doesn't overwrite it.
  if (!isTemplate(name)) useRecentFiles.getState().used(path);
  return opened;
}

/** The name and path a file opens under: a template's is a new, unsaved workbook's. */
export function openedAs(path: string): { path: string | null; name: string } {
  const name = basename(path);
  if (isTemplate(name)) return { path: null, name: `${name.replace(/\.[^./]+$/, '')}1` };
  return { path, name };
}

/** What an error opening `path` says, as a title and a message. */
export function describeProblem(error: unknown, path: string): { title: string; message: string } {
  if (error instanceof OpenProblem) return { title: error.title, message: error.message };
  return {
    title: `‘${basename(path)}’ couldn’t be opened.`,
    message: error instanceof Error ? error.message : String(error),
  };
}
