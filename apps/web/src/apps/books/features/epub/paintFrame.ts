/** Marks a chapter's highlights and search results, without touching its DOM. */
import { rangeOf } from '../../shared/epub/locator';
import { HIGHLIGHT_COLORS, type Highlight, type HighlightColor } from '../../shared/types';

import type { BookFrame } from './frame';
import type { SearchHit } from './search';

export interface Marks {
  highlights: Highlight[];
  hits: SearchHit[];
  active: string | null;
}

export function paintFrame(frame: BookFrame, { highlights, hits, active }: Marks): void {
  frame.annotations.clear();
  const byColor = new Map<HighlightColor, Range[]>();
  for (const mark of highlights) {
    if (mark.anchor.kind !== 'epub' || mark.anchor.spine !== frame.spine) continue;
    const range = rangeOf(frame.doc, mark.anchor);
    if (!range) continue;
    frame.annotations.set(mark.id, range);
    byColor.set(mark.color, [...(byColor.get(mark.color) ?? []), range]);
  }
  for (const color of HIGHLIGHT_COLORS) frame.paint(`nb-${color}`, byColor.get(color) ?? []);

  const found: Range[] = [];
  const current: Range[] = [];
  for (const hit of hits) {
    if (hit.spine !== frame.spine) continue;
    const range = rangeOf(frame.doc, hit.anchor);
    if (!range) continue;
    (hit.id === active ? current : found).push(range);
  }
  frame.paint('nb-search', found);
  frame.paint('nb-search-active', current);
}
