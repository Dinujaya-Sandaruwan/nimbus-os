/**
 * Finding words in a PDF page's text runs and where they sit on the page. A
 * page has no DOM until it's drawn, so this works from what pdf.js extracts:
 * runs of text with a transform and a width.
 */
import { fold, foldQuery } from '../../shared/text-search';

import { mergeLines, type Rect } from './rects';

export interface TextRun {
  str: string;
  /** [a, b, c, d, e, f] from text space to the page. */
  transform: number[];
  width: number;
  hasEOL?: boolean;
}

export interface PageMetrics {
  /** The transform from page to the viewport at scale 1. */
  transform: number[];
  width: number;
  height: number;
}

export interface PageHit {
  rects: Rect[];
  before: string;
  match: string;
  after: string;
}

interface Folded {
  text: string;
  /** Run and character of each folded character. */
  runOf: Int32Array;
  charOf: Int32Array;
  shown: string[];
}

function foldRuns(runs: TextRun[]): Folded {
  const chars: { char: string; run: number; at: number; shown: string }[] = [];
  runs.forEach((run, index) => {
    const str = run.str;
    const nextStarts = runs[index + 1]?.str.trim() ?? '';
    // A word broken at a line's end reads whole again, unless the next line can't carry on from it.
    const brokenWord = Boolean(run.hasEOL) && /[\p{L}]-\s*$/u.test(str) && /^\p{Ll}/u.test(nextStarts);
    const end = brokenWord ? str.replace(/-\s*$/, '').length : str.length;
    for (let at = 0; at < end; at++) {
      const original = str.charAt(at);
      const folded = /\s/.test(original) ? ' ' : fold(original);
      for (const char of folded) chars.push({ char, run: index, at, shown: original });
    }
    if (run.hasEOL && !brokenWord) chars.push({ char: ' ', run: index, at: Math.max(0, str.length - 1), shown: ' ' });
  });
  // Runs of space count once, as they do in a query.
  const kept = chars.filter((item, index) => !(item.char === ' ' && chars[index - 1]?.char === ' '));
  return {
    text: kept.map((item) => item.char).join(''),
    runOf: Int32Array.from(kept, (item) => item.run),
    charOf: Int32Array.from(kept, (item) => item.at),
    shown: kept.map((item) => item.shown),
  };
}

function multiply(a: number[], b: number[]): number[] {
  const [a0 = 1, a1 = 0, a2 = 0, a3 = 1, a4 = 0, a5 = 0] = a;
  const [b0 = 1, b1 = 0, b2 = 0, b3 = 1, b4 = 0, b5 = 0] = b;
  return [
    a0 * b0 + a2 * b1,
    a1 * b0 + a3 * b1,
    a0 * b2 + a2 * b3,
    a1 * b2 + a3 * b3,
    a0 * b4 + a2 * b5 + a4,
    a1 * b4 + a3 * b5 + a5,
  ];
}

/** The part of a run from character `from` up to `to`, as a fraction of the page. */
export function runRect(run: TextRun, from: number, to: number, page: PageMetrics): Rect {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = multiply(page.transform, run.transform);
  const length = Math.max(1, run.str.length);
  const along = Math.hypot(a, b) || 1;
  // A run's width is in the page's units, scale 1, so it needs only the direction from here.
  const dx = (a / along) * run.width;
  const dy = (b / along) * run.width;
  const start = [e + (dx * from) / length, f + (dy * from) / length] as const;
  const end = [e + (dx * to) / length, f + (dy * to) / length] as const;
  // The line's box runs from a little under the baseline to the top of the type.
  const points = [
    [start[0] + c, start[1] + d],
    [end[0] + c, end[1] + d],
    [start[0] - c * 0.2, start[1] - d * 0.2],
    [end[0] - c * 0.2, end[1] - d * 0.2],
  ];
  const xs = points.map((point) => point[0] ?? 0);
  const ys = points.map((point) => point[1] ?? 0);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return [
    left / page.width,
    top / page.height,
    (Math.max(...xs) - left) / page.width,
    (Math.max(...ys) - top) / page.height,
  ];
}

const context = (chars: string[], from: number, to: number) => chars.slice(from, to).join('');

/** Every match of `query` on a page, in reading order of its text. */
export function findInPage(runs: TextRun[], query: string, page: PageMetrics): PageHit[] {
  const needle = foldQuery(query);
  if (!needle) return [];
  const folded = foldRuns(runs);
  const hits: PageHit[] = [];
  let at = folded.text.indexOf(needle);
  while (at !== -1) {
    const end = at + needle.length;
    const rects: Rect[] = [];
    let index = at;
    while (index < end) {
      const run = folded.runOf[index] ?? 0;
      let last = index;
      while (last + 1 < end && folded.runOf[last + 1] === run) last++;
      const info = runs[run];
      if (info) {
        rects.push(runRect(info, folded.charOf[index] ?? 0, (folded.charOf[last] ?? 0) + 1, page));
      }
      index = last + 1;
    }
    let from = Math.max(0, at - 44);
    while (from > 0 && from < at && folded.shown[from - 1] !== ' ') from++;
    let to = Math.min(folded.text.length, end + 60);
    while (to < folded.text.length && to > end && folded.shown[to] !== ' ') to--;
    hits.push({
      rects: mergeLines(rects),
      before: `${from > 0 ? '…' : ''}${context(folded.shown, from, at)}`,
      match: context(folded.shown, at, end),
      after: `${context(folded.shown, end, to)}${to < folded.text.length ? '…' : ''}`,
    });
    at = folded.text.indexOf(needle, end);
  }
  return hits;
}

/** The first words of a page, for a bookmark in the list. */
export function pageExcerpt(runs: TextRun[], length = 120): string {
  const text = runs
    .map((run) => (run.hasEOL ? `${run.str} ` : run.str))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= length) return text;
  const cut = text.lastIndexOf(' ', length);
  return `${text.slice(0, cut > 0 ? cut : length)}…`;
}
