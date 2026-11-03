/** Working out what is at the start of the view, and where a given place is. */
import { nodeAt, pathOf } from '../../shared/epub/locator';

import type { BookFrame } from './frame';

export interface FoundPoint {
  path: string;
  offset: number;
  node: Node;
}

function rectsOf(doc: Document, node: Node): DOMRectList {
  const range = doc.createRange();
  if (node.nodeType === Node.TEXT_NODE) range.selectNodeContents(node);
  else range.selectNode(node);
  return range.getClientRects();
}

/**
 * The first thing in the chapter for which `after` holds, assuming things run
 * in reading order. `after` is true of a rectangle at or past the view's start.
 */
export function firstVisiblePoint(
  frame: BookFrame,
  after: (rect: DOMRect) => boolean,
): FoundPoint | null {
  const { doc } = frame;
  const leaves = frame.leaves();
  const reaches = (index: number) => {
    // Hidden text has no boxes to ask, so the next thing that does answers for it.
    for (let i = index; i < Math.min(leaves.length, index + 40); i++) {
      const node = leaves[i];
      if (!node) break;
      const rects = rectsOf(doc, node);
      const last = rects[rects.length - 1];
      if (last) return after(last);
    }
    return false;
  };
  let low = 0;
  let high = leaves.length - 1;
  let found: Node | null = null;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const node = leaves[mid];
    if (!node) break;
    if (reaches(mid)) {
      found = node;
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }
  if (!found) return null;
  const path = pathOf(doc.body, found);
  if (path === null) return null;
  if (found.nodeType !== Node.TEXT_NODE) return { path, offset: 0, node: found };

  const length = found.nodeValue?.length ?? 0;
  const range = doc.createRange();
  let start = 0;
  let end = Math.max(0, length - 1);
  let offset = end;
  while (start <= end) {
    const mid = (start + end) >> 1;
    range.setStart(found, mid);
    range.setEnd(found, Math.min(length, mid + 1));
    const rect = range.getClientRects()[0];
    if (rect && after(rect)) {
      offset = mid;
      end = mid - 1;
    } else {
      start = mid + 1;
    }
  }
  return { path, offset, node: found };
}

/** A rectangle for a place in the chapter, or null if it no longer exists. */
export function rectAt(frame: BookFrame, path: string, offset: number): DOMRect | null {
  const node = nodeAt(frame.doc.body, path);
  if (!node) return null;
  const range = frame.doc.createRange();
  if (node.nodeType === Node.TEXT_NODE) {
    const length = node.nodeValue?.length ?? 0;
    const at = Math.min(offset, Math.max(0, length - 1));
    range.setStart(node, at);
    range.setEnd(node, Math.min(length, at + 1));
  } else {
    range.selectNode(node);
  }
  const rect = range.getClientRects()[0];
  return rect ?? range.getBoundingClientRect();
}

/** The element a link's fragment points at. */
export function fragmentTarget(doc: Document, fragment: string): Element | null {
  return doc.getElementById(fragment) ?? doc.getElementsByName(fragment)[0] ?? null;
}

/** Words at a place in a chapter, for a bookmark's entry in its list. */
export function excerptAt(frame: BookFrame, node: Node, offset: number, length = 90): string {
  const leaves = frame.leaves();
  let index = leaves.indexOf(node);
  if (index < 0) index = 0;
  let text = '';
  for (let i = index; i < leaves.length && text.length < length; i++) {
    const value = leaves[i]?.nodeValue ?? '';
    text += `${i === index ? value.slice(offset) : value} `;
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, length);
}
