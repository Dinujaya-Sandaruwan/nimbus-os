import type { Node as PMNode } from 'prosemirror-model';

import { showSaveDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { dirname, join } from '@/system/fs/paths';

import type { WriterStore } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import { pagesPdf } from './exportPdf';
import { pageCopy, pageCountOf } from './pageCopy';
import { printPages } from './printPages';

/** File › Print and File › Export's commands, on the window's document. */

/** A file of another kind written from the document, where the person chooses. */
export async function exportAs(
  store: WriterStore,
  windowId: string,
  kind: { label: string; extension: string; write: (doc: PMNode) => Uint8Array },
): Promise<string | null> {
  const { path, name, editor } = store.getState();
  const target = await showSaveDialog({
    windowId,
    directory: path ? dirname(path) : join(fs.home(), 'Documents'),
    defaultName: `${name.replace(/\.[^./]+$/, '')}.${kind.extension}`,
    title: `Export as ${kind.label}`,
  });
  if (!target) return null;
  await fs.write(target, kind.write(editor.doc));
  return target;
}

/** Prints the pages `pages` names, from 0. */
export async function printDocument(store: WriterStore, pages: readonly number[]): Promise<void> {
  const { view, editor, name } = store.getState();
  if (!view) return;
  const copies = pages.map((index) => pageCopy(view, index)).filter((copy) => copy !== null);
  if (copies.length) await printPages(copies, docAttrs(editor.doc).page, name);
}

/** A name ending in `.pdf`, in place of the document's own extension. */
export const withPdf = (name: string): string =>
  /\.pdf$/i.test(name) ? name : `${name.replace(/\.[^./]+$/, '')}.pdf`;

/**
 * Asks where to save a PDF of the whole document and saves it there;
 * the PDF's path, or null when the save was cancelled.
 */
export async function exportPdf(
  store: WriterStore,
  windowId: string,
  progress: (done: number, count: number) => void,
): Promise<string | null> {
  const { view, path, name } = store.getState();
  if (!view) return null;
  const target = await showSaveDialog({
    windowId,
    directory: path ? dirname(path) : join(fs.home(), 'Documents'),
    defaultName: withPdf(name),
    title: 'Publish as PDF',
  });
  if (!target) return null;
  const { page, properties } = docAttrs(store.getState().editor.doc);
  const count = pageCountOf(view);
  const pages = Array.from({ length: count }, (_, index) => index);
  const bytes = await pagesPdf(
    view,
    pages,
    page,
    {
      title: properties.title,
      author: properties.creator,
      subject: properties.subject,
      keywords: properties.keywords,
      created: new Date(),
    },
    (done) => progress(done, count),
  );
  const file = withPdf(target);
  await fs.write(file, bytes);
  return file;
}
