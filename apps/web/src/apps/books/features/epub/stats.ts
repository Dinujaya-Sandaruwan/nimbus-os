/** How much is left, from where the reader is. */
import type { EpubBook } from '../../shared/epub/book';
import type { TocEntry } from '../../shared/epub/toc';

import type { BookFrame } from './frame';
import { fragmentTarget } from './locate';
import type { BookView } from './view';

/** Reading speed in characters of markup-free text a minute, about 250 words. */
const CHARS_PER_MINUTE = 1400;
/** The share of a chapter file's bytes that is text and not markup. */
const TEXT_SHARE = 0.75;

export function timeLeft(book: EpubBook, progress: number): string {
  const minutes = ((1 - progress) * book.totalSize * TEXT_SHARE) / CHARS_PER_MINUTE;
  if (minutes < 1) return 'Under a minute left';
  if (minutes < 60) return `${String(Math.round(minutes))} min left`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes - hours * 60);
  return rest === 0 ? `${String(hours)} h left` : `${String(hours)} h ${String(rest)} min left`;
}

function pageOfEntry(view: BookView, frame: BookFrame, entry: TocEntry): number | null {
  if (!entry.fragment) return 0;
  const target = fragmentTarget(frame.doc, entry.fragment);
  if (!target) return null;
  return view.pageOf(frame, target.getClientRects()[0] ?? target.getBoundingClientRect());
}

export interface Whereabouts {
  entry: TocEntry | null;
  /** Pages left before the next contents entry or the end of the file. */
  pagesLeft: number;
}

/** The contents entry being read now, however many chapters share a file. */
export function whereabouts(book: EpubBook, view: BookView, spine: number): Whereabouts {
  const frame = view.frameFor(spine);
  const { page, pages } = view.stats();
  let entry: TocEntry | null = null;
  let nextPage: number | null = null;
  for (const candidate of book.flatToc) {
    if (candidate.spine < spine) {
      entry = candidate;
      continue;
    }
    if (candidate.spine > spine) break;
    const at = frame ? pageOfEntry(view, frame, candidate) : 0;
    if (at === null) continue;
    if (at <= page) {
      entry = candidate;
    } else {
      nextPage = at;
      break;
    }
  }
  const end = nextPage ?? pages;
  return { entry, pagesLeft: Math.max(0, end - page - 1) };
}
