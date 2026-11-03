/**
 * Finding text in a tree of DOM nodes, for EPUB chapters and PDF text layers
 * alike. Matching ignores case, accents, curly quotes and soft hyphens, and
 * runs across the node boundaries inline markup leaves in the middle of words.
 */

const PUNCTUATION: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  ' ': ' ',
};

export function fold(char: string): string {
  const code = char.charCodeAt(0);
  if (code < 128) return char.toLowerCase();
  if (code === 0xad) return '';
  const mapped = PUNCTUATION[char];
  if (mapped) return mapped;
  return char
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

export function foldQuery(query: string): string {
  let out = '';
  for (const char of query.trim()) out += fold(char);
  return out.replace(/\s+/g, ' ');
}

export interface FoldedText {
  text: string;
  /** Index of each folded character in `nodes`. */
  nodeOf: Int32Array;
  /** Offset within that node of each folded character. */
  offsetOf: Int32Array;
  /** What was on the page for each folded character, for showing to a reader. */
  shown: string[];
  nodes: Text[];
}

const BLOCKY =
  /^(address|article|aside|blockquote|br|dd|div|dl|dt|figcaption|figure|h[1-6]|hr|li|ol|p|pre|section|table|td|th|tr|ul)$/;

/** Every text node under `root` folded for matching, with a map back to the original. */
export function foldNodes(root: Node): FoldedText {
  const doc = root.ownerDocument ?? (root as Document);
  const nodes: Text[] = [];
  const chars: string[] = [];
  const shown: string[] = [];
  const nodeOf: number[] = [];
  const offsetOf: number[] = [];
  let lastSpace = true;
  const pushSpace = (nodeIndex: number, offset: number) => {
    if (lastSpace) return;
    chars.push(' ');
    shown.push(' ');
    nodeOf.push(nodeIndex);
    offsetOf.push(offset);
    lastSpace = true;
  };
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) =>
      node.nodeType === Node.ELEMENT_NODE && (node as Element).localName === 'style'
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (BLOCKY.test((node as Element).localName)) {
        pushSpace(Math.max(0, nodes.length - 1), nodes.at(-1)?.length ?? 0);
      }
      continue;
    }
    const text = node as Text;
    const value = text.nodeValue ?? '';
    const index = nodes.length;
    nodes.push(text);
    for (let i = 0; i < value.length; i++) {
      const char = value.charAt(i);
      const code = char.charCodeAt(0);
      if (code === 32 || code === 10 || code === 9 || code === 13) {
        pushSpace(index, i);
        continue;
      }
      const folded = fold(char);
      let original = char;
      for (const piece of folded) {
        if (piece === ' ') {
          pushSpace(index, i);
          continue;
        }
        chars.push(piece);
        shown.push(original);
        original = '';
        nodeOf.push(index);
        offsetOf.push(i);
        lastSpace = false;
      }
    }
  }
  return {
    text: chars.join(''),
    nodeOf: Int32Array.from(nodeOf),
    offsetOf: Int32Array.from(offsetOf),
    shown,
    nodes,
  };
}

export interface TextHit {
  range: Range;
  /** Whole words either side, up to about `context` characters, for a result list. */
  before: string;
  match: string;
  after: string;
}

function rangeForMatch(doc: Document, folded: FoldedText, start: number, end: number): Range | null {
  const startNode = folded.nodes[folded.nodeOf[start] ?? -1];
  const endNode = folded.nodes[folded.nodeOf[end] ?? -1];
  if (!startNode || !endNode) return null;
  const range = doc.createRange();
  range.setStart(startNode, folded.offsetOf[start] ?? 0);
  range.setEnd(endNode, Math.min(endNode.length, (folded.offsetOf[end] ?? 0) + 1));
  return range;
}

/** The text before a point, starting at a word, with a mark if there was more. */
function wordsBefore(shown: string[], at: number, context: number): string {
  const from = Math.max(0, at - context);
  const text = shown.slice(from, at).join('');
  if (from === 0) return text;
  const space = text.indexOf(' ');
  return `…${space < 0 ? text : text.slice(space + 1)}`;
}

function wordsAfter(shown: string[], at: number, context: number): string {
  const to = at + context;
  const text = shown.slice(at, to).join('');
  if (to >= shown.length) return text;
  const space = text.lastIndexOf(' ');
  return `${space < 0 ? text : text.slice(0, space)}…`;
}

/** All matches of an already folded `needle`, up to `limit`. */
export function findInNodes(root: Node, needle: string, limit = 500, context = 48): TextHit[] {
  if (!needle) return [];
  const doc = root.ownerDocument ?? (root as Document);
  const folded = foldNodes(root);
  const hits: TextHit[] = [];
  let from = 0;
  while (hits.length < limit) {
    const at = folded.text.indexOf(needle, from);
    if (at < 0) break;
    const last = at + needle.length - 1;
    const range = rangeForMatch(doc, folded, at, last);
    if (range) {
      hits.push({
        range,
        before: wordsBefore(folded.shown, at, context),
        match: folded.shown.slice(at, last + 1).join(''),
        after: wordsAfter(folded.shown, last + 1, context),
      });
    }
    from = at + Math.max(1, needle.length);
  }
  return hits;
}
