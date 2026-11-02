import type { Node as PMNode } from 'prosemirror-model';

import { isAccepted } from './personal';
import type { Speller } from './speller';
import { findWords, type WordRange } from './words';

/** The next misspelled word from a position on, wrapping round to where the check began once. */
export async function nextMisspelling(
  doc: PMNode,
  speller: Speller,
  from: number,
  began: number,
): Promise<WordRange | null> {
  const words = findWords(doc);
  const wrong = await speller.check(words.map((range) => range.word));
  const missing = words.filter((range) => wrong.has(range.word) && !isAccepted(range.word));
  const ahead = missing.find((range) => range.from >= from);
  if (ahead) return ahead;
  // Past the end: on to the part before where the check began, when that isn't done yet.
  if (from >= began) return missing.find((range) => range.to <= began) ?? null;
  return null;
}

/** The sentence or so around a word, for the pane to show it in. */
export function contextOf(doc: PMNode, range: Pick<WordRange, 'from' | 'to'>) {
  const block = doc.resolve(range.from).parent;
  const start = doc.resolve(range.from).start();
  const text = (from: number, to: number) => doc.textBetween(from, to, ' ', ' ');
  const end = start + block.content.size;
  const before = text(Math.max(start, range.from - 60), range.from);
  const after = text(range.to, Math.min(end, range.to + 60));
  return {
    before: (range.from - 60 > start ? '…' : '') + before,
    word: text(range.from, range.to),
    after: after + (range.to + 60 < end ? '…' : ''),
  };
}
