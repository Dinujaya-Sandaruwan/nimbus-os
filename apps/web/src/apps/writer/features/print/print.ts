import type { WriterStore } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import { pageCopy } from './pageCopy';
import { printPages } from './printPages';

/** File › Print's command, on the window's document. */

/** Prints the pages `pages` names, from 0. */
export async function printDocument(store: WriterStore, pages: readonly number[]): Promise<void> {
  const { view, editor, name } = store.getState();
  if (!view) return;
  const copies = pages.map((index) => pageCopy(view, index)).filter((copy) => copy !== null);
  if (copies.length) await printPages(copies, docAttrs(editor.doc).page, name);
}
