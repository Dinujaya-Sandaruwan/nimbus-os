import type { Node as PMNode } from 'prosemirror-model';

/** What Word's Word Count reports, for the document or a selection. */
export interface Counts {
  words: number;
  /** Characters other than spaces, tabs and line breaks. */
  characters: number;
  charactersWithSpaces: number;
  /** Paragraphs with any text in them; Word skips empty ones. */
  paragraphs: number;
}

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** Characters as a reader sees them, so an emoji or an accented letter is one. */
function length(text: string): number {
  let count = 0;
  for (const _ of graphemes.segment(text)) count += 1;
  return count;
}

const leafText = (leaf: PMNode): string => leaf.type.spec.leafText?.(leaf) ?? '';

/** Counts words and characters between two positions, as Word counts them. */
export function countText(doc: PMNode, from = 0, to = doc.content.size): Counts {
  let words = 0;
  let characters = 0;
  let charactersWithSpaces = 0;
  let paragraphs = 0;
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    const start = Math.max(from, pos + 1);
    const end = Math.min(to, pos + 1 + node.content.size);
    const text = doc.textBetween(start, end, '\n', leafText);
    const tokens = text.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return false;
    paragraphs += 1;
    words += tokens.length;
    for (const token of tokens) characters += length(token);
    charactersWithSpaces += length(text.replace(/\n/g, ''));
    return false;
  });
  return { words, characters, charactersWithSpaces, paragraphs };
}
