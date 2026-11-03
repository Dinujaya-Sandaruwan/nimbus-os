/**
 * Positions in a chapter that survive font and window changes: a path of
 * child indices from the body to a node, plus a character offset. Paths are
 * stable because nothing ever changes a chapter's DOM. Highlights are painted
 * with the CSS Custom Highlight API rather than by wrapping text in elements.
 */

export interface TextPoint {
  /** Child indices from the body, like "3/0/1". */
  path: string;
  offset: number;
}

export function pathOf(body: Node, node: Node): string | null {
  const parts: number[] = [];
  let at: Node = node;
  while (at !== body) {
    const parent: Node | null = at.parentNode;
    if (!parent) return null;
    parts.unshift(Array.prototype.indexOf.call(parent.childNodes, at));
    at = parent;
  }
  return parts.join('/');
}

export function nodeAt(body: Node, path: string): Node | null {
  let at: Node = body;
  if (!path) return body;
  for (const part of path.split('/')) {
    const child: Node | undefined = at.childNodes[Number(part)];
    if (!child) return null;
    at = child;
  }
  return at;
}

const REPLACED = new Set(['img', 'svg', 'image', 'video', 'audio', 'canvas', 'hr']);

/** The text and pictures of a chapter in reading order, skipping what can't be seen. */
export function leavesOf(body: Node): Node[] {
  const out: Node[] = [];
  const doc = body.ownerDocument ?? (body as Document);
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        return /\S/.test(node.nodeValue ?? '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
      const name = (node as Element).localName;
      if (name === 'style') return NodeFilter.FILTER_REJECT;
      if (REPLACED.has(name)) return NodeFilter.FILTER_ACCEPT;
      return NodeFilter.FILTER_SKIP;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) out.push(node);
  return out;
}

/** The range at `point`, one character long where possible. */
export function rangeAt(doc: Document, point: TextPoint): Range | null {
  const node = nodeAt(doc.body, point.path);
  if (!node) return null;
  const range = doc.createRange();
  if (node.nodeType === Node.TEXT_NODE) {
    const length = node.nodeValue?.length ?? 0;
    const offset = Math.min(point.offset, Math.max(0, length - 1));
    range.setStart(node, offset);
    range.setEnd(node, Math.min(length, offset + 1));
  } else {
    range.selectNode(node);
  }
  return range;
}

export interface RangeAnchor {
  start: TextPoint;
  end: TextPoint;
}

export function anchorOf(body: Node, range: Range): RangeAnchor | null {
  const start = pathOf(body, range.startContainer);
  const end = pathOf(body, range.endContainer);
  if (start === null || end === null) return null;
  return {
    start: { path: start, offset: range.startOffset },
    end: { path: end, offset: range.endOffset },
  };
}

export function rangeOf(doc: Document, anchor: RangeAnchor): Range | null {
  const start = nodeAt(doc.body, anchor.start.path);
  const end = nodeAt(doc.body, anchor.end.path);
  if (!start || !end) return null;
  try {
    const range = doc.createRange();
    range.setStart(start, anchor.start.offset);
    range.setEnd(end, anchor.end.offset);
    return range;
  } catch {
    return null;
  }
}

/** Whether point `a` comes at or before point `b` in the chapter. */
export function comparePoints(a: TextPoint, b: TextPoint): number {
  const left = a.path ? a.path.split('/').map(Number) : [];
  const right = b.path ? b.path.split('/').map(Number) : [];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  if (left.length !== right.length) return left.length - right.length;
  return a.offset - b.offset;
}
