import type { Footnote } from '../../shared/markdown/blocks';

/** Numbers footnotes in the order they're defined. */
export function footnoteNumbers(footnotes: readonly Footnote[]): ReadonlyMap<string, number> {
  return new Map(footnotes.map((footnote, index) => [footnote.id, index + 1]));
}
