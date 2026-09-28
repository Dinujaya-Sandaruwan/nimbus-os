import type { ResolvedPos } from 'prosemirror-model';

/**
 * The word around a position: letters, digits and apostrophes, as Word
 * takes a word when a command acts on the word at the cursor. Null
 * between words.
 */
export function wordAt($pos: ResolvedPos): { from: number; to: number } | null {
  const parent = $pos.parent;
  // One character a position, so offsets in the text are offsets in the paragraph.
  const text = parent.textBetween(0, parent.content.size, undefined, '￼');
  const isWord = (char: string | undefined) => !!char && /[\p{L}\p{N}_'’]/u.test(char);
  let start = $pos.parentOffset;
  let end = start;
  while (isWord(text[start - 1])) start--;
  while (isWord(text[end])) end++;
  if (start === end) return null;
  const base = $pos.start();
  return { from: base + start, to: base + end };
}
