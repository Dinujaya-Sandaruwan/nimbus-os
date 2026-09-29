import type { Node as PMNode } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';

import { schema } from '../model/schema';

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
