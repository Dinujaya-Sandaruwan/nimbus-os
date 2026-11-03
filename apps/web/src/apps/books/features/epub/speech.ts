/**
 * Read aloud's text: a page broken into whole sentences, each with the range it
 * covers, however much inline markup they run across.
 */
export interface SpokenChunk {
  text: string;
  range: Range;
  /** The last of its paragraph or heading, so a longer breath follows. */
  endsBlock: boolean;
}

/** Longer sentences are split, at a clause if there is one: voices rush or cut off very long input. */
export const MAX_CHUNK = 240;
const MIN_SPLIT = 80;

const BLOCK =
  /^(address|article|aside|blockquote|body|caption|center|dd|details|div|dl|dt|figcaption|figure|footer|h[1-6]|header|li|main|nav|ol|p|pre|section|summary|table|td|th|tr|ul)$/i;
/** Text that's on the page but isn't part of the sentence: footnote marks and ruby glosses. */
const UNSPOKEN =
  'rt, rp, script, style, sup a, a sup, [role="doc-noteref"], [aria-hidden="true"], [epub\\:type~="noteref"]';

const ABBREVIATIONS = new Set(
  'mr mrs ms mx dr prof st sr jr vs fig vol ch pp ed inc ltd gen col sgt capt lt rev hon mt ft e.g i.e cf al approx dept est'.split(' '),
);

interface Piece {
  node: Node;
  start: number;
  end: number;
}

function blockOf(node: Node): Element | null {
  let element = node.parentElement;
  while (element && !BLOCK.test(element.localName)) element = element.parentElement;
  return element;
}

/** Whether the full stop at `dot` closes a sentence or just an abbreviation or initial. */
function endsSentence(text: string, dot: number, after: number): boolean {
  if (text[dot] !== '.') return true;
  const next = /\S/.exec(text.slice(after))?.[0];
  if (next === undefined) return true;
  if (/\p{Ll}/u.test(next)) return false;
  const word = /[\p{L}.]*$/u.exec(text.slice(Math.max(0, dot - 12), dot))?.[0] ?? '';
  if (/^\p{Lu}$/u.test(word)) return false;
  if (word.toLowerCase() === 'no' && /\d/.test(next)) return false;
  return !ABBREVIATIONS.has(word.toLowerCase());
}

/** Where a too-long stretch should break: after a clause, otherwise between words. */
function splitPoint(text: string, start: number, end: number): number {
  const limit = Math.min(end, start + MAX_CHUNK);
  const window = text.slice(start, limit);
  let clause = -1;
  for (const match of window.matchAll(/[,;:—–]\s/g)) clause = match.index + match[0].length;
  if (clause >= MIN_SPLIT) return start + clause;
  const space = window.lastIndexOf(' ');
  return space >= MIN_SPLIT ? start + space + 1 : limit;
}

function sentenceEnds(text: string): number[] {
  const ends: number[] = [];
  for (const match of text.matchAll(/[.!?…]+["'”’»)\]]*(?=\s|$)/g)) {
    const after = match.index + match[0].length;
    const marks = match[0].search(/[^.!?…]|$/);
    const dot = match.index + marks - 1;
    if (endsSentence(text, dot, after)) ends.push(after);
  }
  return ends;
}

function spokenText(raw: string): string {
  return raw.replace(/­/g, '').replace(/\s+/g, ' ').trim();
}

/** Turns one block's text into chunks. */
function chunksOfBlock(pieces: Piece[], doc: Document): SpokenChunk[] {
  const text = pieces.map(({ node, start, end }) => (node.nodeValue ?? '').slice(start, end)).join('');
  const position = (at: number): [Node, number] | null => {
    let seen = 0;
    for (const { node, start, end } of pieces) {
      const length = end - start;
      if (at <= seen + length) return [node, start + at - seen];
      seen += length;
    }
    return null;
  };
  const chunks: SpokenChunk[] = [];
  const add = (from: number, to: number) => {
    const raw = text.slice(from, to);
    const said = spokenText(raw);
    // A line of asterisks has nothing in it to say.
    if (!/[\p{L}\p{N}]/u.test(said)) return;
    const lead = raw.length - raw.trimStart().length;
    const tail = raw.length - raw.trimEnd().length;
    const first = position(from + lead);
    const last = position(to - tail);
    if (!first || !last) return;
    const range = doc.createRange();
    range.setStart(first[0], first[1]);
    range.setEnd(last[0], last[1]);
    chunks.push({ text: said, range, endsBlock: false });
  };
  let start = 0;
  for (const end of [...sentenceEnds(text), text.length]) {
    while (end - start > MAX_CHUNK) {
      const split = splitPoint(text, start, end);
      add(start, split);
      start = split;
    }
    if (end > start) add(start, end);
    start = end;
  }
  const final = chunks.at(-1);
  if (final) final.endsBlock = true;
  return chunks;
}

/** The sentences from a text node onward, with a range for each. */
export function chunksFrom(leaves: Node[], from: number, offset: number, doc: Document): SpokenChunk[] {
  const chunks: SpokenChunk[] = [];
  let block: Element | null = null;
  let pieces: Piece[] = [];
  const flush = () => {
    if (pieces.length > 0) chunks.push(...chunksOfBlock(pieces, doc));
    pieces = [];
  };
  for (let i = from; i < leaves.length; i++) {
    const node = leaves[i];
    if (!node) continue;
    if (node.nodeType !== Node.TEXT_NODE) {
      flush();
      continue;
    }
    if (node.parentElement?.closest(UNSPOKEN)) continue;
    const own = blockOf(node);
    if (own !== block) flush();
    block = own;
    const length = node.nodeValue?.length ?? 0;
    const start = i === from ? Math.min(offset, length) : 0;
    if (length > start) pieces.push({ node, start, end: length });
  }
  flush();
  return chunks;
}

/** The first sentence starting at or after a point on the page, or the last there is. */
export function chunkIndexAt(chunks: SpokenChunk[], node: Node | null, offset: number): number {
  if (!node) return 0;
  const at = chunks.findIndex(({ range }) => {
    if (range.startContainer === node && range.startOffset >= offset) return true;
    try {
      return range.comparePoint(node, offset) < 0;
    } catch {
      return false;
    }
  });
  return at === -1 ? Math.max(0, chunks.length - 1) : at;
}
