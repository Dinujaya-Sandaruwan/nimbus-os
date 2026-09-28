import type { Node as PMNode } from 'prosemirror-model';

import type { Match } from './search';

/** How much of a result's paragraph the pane shows on each side of it. */
const CONTEXT = 40;

/** A result as the Navigation pane lists it: the text found, amid its paragraph's. */
export interface ResultContext {
  before: string;
  text: string;
  after: string;
}

export function resultContext(doc: PMNode, match: Pick<Match, 'from' | 'to'>): ResultContext {
  const $from = doc.resolve(match.from);
  const $to = doc.resolve(match.to);
  const start = Math.max($from.start(), match.from - CONTEXT);
  const end = Math.min($to.end(), match.to + CONTEXT);
  const read = (from: number, to: number) => doc.textBetween(from, to, ' ', ' ');
  const before = read(start, match.from);
  const after = read(match.to, end);
  return {
    // Cut at a space, as Word does, rather than mid-word.
    before: start > $from.start() ? `…${before.replace(/^\S*\s/, '')}` : before,
    text: read(match.from, match.to),
    after: end < $to.end() ? `${after.replace(/\s\S*$/, '')}…` : after,
  };
}
