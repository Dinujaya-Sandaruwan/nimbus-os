import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command, type Transaction } from 'prosemirror-state';

import { schema } from '../../shared/model/schema';

/** The Bookmark dialog's name in the store. */
export const BOOKMARK_DIALOG = 'bookmark';

/** The bookmarks in a document, by name, with where each sits. */
export function bookmarks(doc: PMNode): Map<string, number> {
  const found = new Map<string, number>();
  doc.descendants((node, pos) => {
    if (node.type === schema.nodes.bookmark) found.set(String(node.attrs.name), pos);
    return !node.isTextblock || node.childCount > 0;
  });
  return found;
}

/**
 * The bookmark a link or cross-reference to a heading goes to: the one
 * at its start, or a new hidden one named as Word names them, `_Toc` or
 * `_Ref` and nine digits. Null when `heading` isn't before a paragraph.
 */
export function markHeading(
  tr: Transaction,
  heading: number,
  prefix: '_Toc' | '_Ref',
): string | null {
  const node = tr.doc.nodeAt(heading);
  if (!node?.isTextblock) return null;
  const first = node.firstChild;
  if (first?.type === schema.nodes.bookmark) return String(first.attrs.name);
  const taken = bookmarks(tr.doc);
  let name: string;
  do name = `${prefix}${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
  while (taken.has(name));
  tr.insert(heading + 1, schema.nodes.bookmark.create({ name }));
  return name;
}

/** Word's rule: a letter first, then letters, digits and underscores, 40 at most. */
export function validBookmarkName(name: string): boolean {
  return /^\p{L}[\p{L}\p{N}_]{0,39}$/u.test(name);
}

export interface BookmarkEntry {
  name: string;
  pos: number;
}

/**
 * The bookmarks the dialog lists, by name or by where they sit; hidden
 * ones (named with `_`, as Word names those it makes) only when asked.
 */
export function bookmarkList(
  doc: PMNode,
  sort: 'name' | 'location',
  hidden: boolean,
): BookmarkEntry[] {
  const entries = [...bookmarks(doc)]
    .map(([name, pos]) => ({ name, pos }))
    .filter((entry) => hidden || !entry.name.startsWith('_'));
  return sort === 'name'
    ? entries.sort((a, b) => a.name.localeCompare(b.name))
    : entries.sort((a, b) => a.pos - b.pos);
}

/** The bookmark right at the cursor, as Word selects it in the list. */
export function bookmarkAtCursor(doc: PMNode, pos: number): string | null {
  const $pos = doc.resolve(pos);
  for (const node of [$pos.nodeAfter, $pos.nodeBefore])
    if (node?.type === schema.nodes.bookmark) return String(node.attrs.name);
  return null;
}

function without(tr: Transaction, name: string): Transaction {
  const pos = bookmarks(tr.doc).get(name);
  return pos === undefined ? tr : tr.delete(pos, pos + 1);
}

/** Add: the bookmark at the start of the selection, moved there if it's already elsewhere. */
export function addBookmark(name: string): Command {
  return (state, dispatch) => {
    if (!validBookmarkName(name) || !state.selection.$from.parent.inlineContent) return false;
    if (!dispatch) return true;
    const tr = state.tr;
    const at = state.selection.from;
    without(tr, name);
    const pos = tr.mapping.map(at, -1);
    tr.insert(pos, schema.nodes.bookmark.create({ name }));
    dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 1)));
    return true;
  };
}

/** Delete: takes the bookmark out, leaving the text around it. */
export function deleteBookmark(name: string): Command {
  return (state, dispatch) => {
    if (!bookmarks(state.doc).has(name)) return false;
    dispatch?.(without(state.tr, name));
    return true;
  };
}

/** Go To: the cursor to the bookmark, scrolled into view. */
export function goToBookmark(name: string): Command {
  return (state, dispatch) => {
    const pos = bookmarks(state.doc).get(name);
    if (pos === undefined) return false;
    const tr = state.tr;
    dispatch?.(tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView());
    return true;
  };
}
