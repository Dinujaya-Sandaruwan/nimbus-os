import type { Node as PMNode } from 'prosemirror-model';

/** A word as it stands in the document. */
export interface WordRange {
  from: number;
  to: number;
  word: string;
}

/** What stands in, one position each, for what isn't text: tabs, breaks, pictures, fields. */
const OBJECT = '￼';

const SPACED = /[^\s￼]+/gu;
/** Addresses and paths aren't prose, so nothing in them is misspelled. */
const ADDRESS = /:\/\/|^www\.|@|\.(?:com|org|net|io|co|edu|gov)\b|[\\/]\p{L}/iu;
const CHUNK = /[\p{L}\p{M}\p{N}_'’]+/gu;
const INNER_CAPITAL = /\p{Ll}\p{Lu}/u;

/** The word a dictionary knows it by, with a typed apostrophe for a curly one. */
export const normalWord = (word: string): string => word.replace(/’/g, "'");

/** Word's defaults: skips words in capitals, with numbers in, and camelCase names. */
function checkable(word: string): boolean {
  const letters = word.replace(/['’\p{M}]/gu, '');
  if (letters.length < 2) return false;
  if (/[\p{N}_]/u.test(word)) return false;
  if (word === word.toUpperCase()) return false;
  return !INNER_CAPITAL.test(word);
}

/** The words of one line of text, by offset. */
export function wordsInText(text: string): { start: number; end: number; word: string }[] {
  const found: { start: number; end: number; word: string }[] = [];
  for (const spaced of text.matchAll(SPACED)) {
    if (ADDRESS.test(spaced[0])) continue;
    for (const chunk of spaced[0].matchAll(CHUNK)) {
      // Quotation marks hug words without being part of them.
      const word = chunk[0].replace(/^['’]+/, '').replace(/['’]+$/, '');
      if (!word || !checkable(word)) continue;
      const start = spaced.index + chunk.index + chunk[0].indexOf(word);
      found.push({ start, end: start + word.length, word });
    }
  }
  return found;
}

/** Every checkable word in a document, in order, with its document position. */
export function findWords(doc: PMNode): WordRange[] {
  const found: WordRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = '';
    node.forEach((child) => {
      text += child.isText ? (child.text ?? '') : OBJECT.repeat(child.nodeSize);
    });
    for (const { start, end, word } of wordsInText(text)) {
      found.push({ from: pos + 1 + start, to: pos + 1 + end, word });
    }
    return false;
  });
  return found;
}
