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
}

const MAX_BYTES = 128 * 1024 * 1024;

export const isWordFile = (name: string): boolean => /\.docx$/i.test(name);

/** What the Open panel offers: folders to browse, and Word documents. */
export const openable = (entry: FileEntry): boolean =>
  entry.type === 'directory' || isWordFile(entry.name);

/** Where a document is saved when it has never been. */
export const documentsFolder = (): string => join(fs.home(), 'Documents');

/** A name ending in `.docx`, as Save As suggests it. */
export const withDocx = (name: string): string =>
  isWordFile(name) ? name : `${name.replace(/\.[^./]+$/, '')}.docx`;

/** The document in the file at `path`, which then heads the Recent list. */
export async function loadDocument(path: string, format: FileFormat): Promise<PMNode> {
  const entry = await fs.stat(path);
  if (!entry) throw new Error('The file no longer exists.');
  if (!isWordFile(entry.name))
    throw new Error('Writer opens Word documents (.docx). Save the file as one to open it here.');
  if (entry.size > MAX_BYTES) throw new Error('This file is too large to open.');
  const doc = format.read(await fs.read(path));
  useRecentFiles.getState().used(path);
  return doc;
}
