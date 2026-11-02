import type { Node as PMNode } from 'prosemirror-model';

import { fs, type FileEntry } from '@/system/fs';
import { join } from '@/system/fs/paths';

import { useRecentFiles } from './recent';

/**
 * Documents in and out of files. The app says how a document is read
 * from and written to bytes, so this feature needn't know the formats.
 */

export interface FileFormat {
  /** A file's bytes as a document; throws, saying why, when it can't. */
  read: (bytes: Uint8Array) => PMNode;
  write: (doc: PMNode) => Uint8Array;
  /**
   * Other kinds of file opened by converting them, by extension, as Word
   * opens a PDF. They're saved as Word documents.
   */
  imports: Readonly<Record<string, (bytes: Uint8Array) => Promise<PMNode>>>;
}

const MAX_BYTES = 128 * 1024 * 1024;

export const isWordFile = (name: string): boolean => /\.docx$/i.test(name);

const extension = (name: string): string => /\.([^./]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';

/** How a file of another kind is converted, if it can be. */
const importer = (name: string, format: FileFormat) => {
  const ext = extension(name);
  return Object.hasOwn(format.imports, ext) ? format.imports[ext] : undefined;
};

/** Whether Writer opens a file of this name, as a Word document or by converting it. */
export const opensName = (name: string, format: FileFormat): boolean =>
  isWordFile(name) || !!importer(name, format);

/** What the Open panel offers: folders to browse and the files Writer opens. */
export const openable =
  (format: FileFormat) =>
  (entry: FileEntry): boolean =>
    entry.type === 'directory' || opensName(entry.name, format);

/** Where a document is saved when it has never been. */
export const documentsFolder = (): string => join(fs.home(), 'Documents');

/** A name ending in `.docx`, as Save As suggests it. */
export const withDocx = (name: string): string =>
  isWordFile(name) ? name : `${name.replace(/\.[^./]+$/, '')}.docx`;

/** The document in the file at `path`, which then heads the Recent list. */
export async function loadDocument(path: string, format: FileFormat): Promise<PMNode> {
  const entry = await fs.stat(path);
  if (!entry) throw new Error('The file no longer exists.');
  const convert = importer(entry.name, format);
  if (!isWordFile(entry.name) && !convert)
    throw new Error(
      'Writer can’t open this kind of file. Save it as a Word document (.docx) to open it here.',
    );
  if (entry.size > MAX_BYTES) throw new Error('This file is too large to open.');
  const bytes = await fs.read(path);
  const doc = convert ? await convert(bytes) : format.read(bytes);
  useRecentFiles.getState().used(path);
  return doc;
}
