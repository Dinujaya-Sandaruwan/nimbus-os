/** Search through a whole book, one chapter at a time, without touching the page. */
import type { EpubBook } from '../../shared/epub/book';
import { anchorOf, type RangeAnchor } from '../../shared/epub/locator';
import { findInNodes, foldQuery } from '../../shared/text-search';

export interface SearchHit {
  id: string;
  spine: number;
  anchor: RangeAnchor;
  before: string;
  match: string;
  after: string;
}

const MAX_HITS = 1000;

// Read through a function because it changes during the awaits between checks.
const isAborted = (signal: AbortSignal) => signal.aborted;

export async function searchBook(
  book: EpubBook,
  query: string,
  signal: AbortSignal,
  onChapter: (hits: SearchHit[], done: number, total: number) => void,
): Promise<void> {
  const needle = foldQuery(query);
  if (!needle) return;
  let count = 0;
  const total = book.spine.length;
  for (const item of book.spine) {
    if (signal.aborted) return;
    const doc = await book.chapterDocument(item.index).catch(() => null);
    if (isAborted(signal)) return;
    const hits: SearchHit[] = [];
    if (doc) {
      for (const hit of findInNodes(doc.body, needle, MAX_HITS - count)) {
        const anchor = anchorOf(doc.body, hit.range);
        if (!anchor) continue;
        hits.push({
          id: `${String(item.index)}-${String(hits.length)}`,
          spine: item.index,
          anchor,
          before: hit.before,
          match: hit.match,
          after: hit.after,
        });
      }
    }
    count += hits.length;
    onChapter(hits, item.index + 1, total);
    if (count >= MAX_HITS) return;
    // Yields so typing and the page stay responsive in a huge book.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
