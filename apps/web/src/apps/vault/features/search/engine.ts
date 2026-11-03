/**
 * Full-text search over the notes the index has read so far: quoted phrases,
 * words that must all appear, and tag:, path: and file: filters. It runs in
 * short slices, so it never holds up typing however large the vault.
 */
import type { NoteFacts } from '../../shared/markdown/facts';
import { noteTitle } from '../../shared/resolve';

import { plainLine } from './plainLine';

export interface SearchQuery {
  /** Lower-cased words and phrases, all of which must appear. */
  terms: string[];
  tags: string[];
  paths: string[];
  files: string[];
  /** The same filters written with a dash: notes matching any of these are left out. */
  without: { tags: string[]; paths: string[]; files: string[] };
}

const TOKEN = /(-?)(?:(tag|path|file):)?(?:"([^"]*)"?|(\S+))/gi;

export function parseQuery(raw: string): SearchQuery {
  const query: SearchQuery = {
    terms: [],
    tags: [],
    paths: [],
    files: [],
    without: { tags: [], paths: [], files: [] },
  };
  for (const match of raw.matchAll(TOKEN)) {
    const value = (match[3] ?? match[4] ?? '').toLowerCase();
    if (!value) continue;
    const dash = match[1] ?? '';
    const filters = dash ? query.without : query;
    switch (match[2]?.toLowerCase()) {
      case 'tag':
        filters.tags.push(value.replace(/^#/, ''));
        break;
      case 'path':
        filters.paths.push(value);
        break;
      case 'file':
        filters.files.push(value);
        break;
      default:
        query.terms.push(dash + value);
    }
  }
  return query;
}

export const isEmptyQuery = ({ terms, tags, paths, files, without }: SearchQuery) =>
  ![terms, tags, paths, files, without.tags, without.paths, without.files].some(
    (list) => list.length,
  );

export interface Snippet {
  line: number;
  text: string;
  /** Where in `text` the words are, as [start, end) pairs. */
  ranges: [number, number][];
}

export interface SearchHit {
  rel: string;
  snippets: Snippet[];
  /** How many matching lines there are, including ones not shown. */
  count: number;
}

const MAX_SNIPPETS = 3;
const SNIPPET_CHARS = 180;

export function rangesIn(line: string, terms: readonly string[]): [number, number][] {
  const lower = line.toLowerCase();
  const ranges: [number, number][] = [];
  for (const term of terms) {
    let at = lower.indexOf(term);
    while (at !== -1) {
      ranges.push([at, at + term.length]);
      at = lower.indexOf(term, at + term.length);
    }
  }
  return ranges.sort((a, b) => a[0] - b[0]);
}

/** The words a note is looked through for, without those that leave notes out. */
export const wantedTerms = ({ terms }: SearchQuery) =>
  terms.filter((term) => !(term.startsWith('-') && term.length > 1));

/** Cuts a long line down to the part around its first match. */
function cut(line: string, ranges: [number, number][]): Omit<Snippet, 'line'> {
  if (line.length <= SNIPPET_CHARS) return { text: line, ranges };
  const first = ranges[0]?.[0] ?? 0;
  const start = Math.max(0, first - 40);
  const end = Math.min(line.length, start + SNIPPET_CHARS);
  const lead = start > 0 ? '…' : '';
  const text = lead + line.slice(start, end) + (end < line.length ? '…' : '');
  const shift = lead.length - start;
  return {
    text,
    ranges: ranges
      .filter(([from, to]) => from >= start && to <= end)
      .map(([from, to]) => [from + shift, to + shift]),
  };
}

/** Where a tag is written in a line, not counting longer tags that start the same. */
function tagRanges(line: string, tags: readonly string[]): [number, number][] {
  const lower = line.toLowerCase();
  return rangesIn(
    line,
    tags.map((tag) => `#${tag}`),
  ).filter(([, to]) => !/[\p{L}\p{N}_-]/u.test(lower.charAt(to)));
}

/** Where a note's own words start, after any properties at the top. */
function bodyStart(lines: readonly string[]): number {
  if (lines[0]?.trim() !== '---') return 0;
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---');
  return end === -1 ? 0 : end + 1;
}

/**
 * Something to show for a note found by filters alone: the lines with the tag, or else the
 * start of the note, so that it isn't only a name.
 */
function contextOf(query: SearchQuery, text: string): Pick<SearchHit, 'snippets' | 'count'> {
  const lines = text.split('\n');
  const snippets: Snippet[] = [];
  let count = 0;
  if (query.tags.length) {
    for (const [index, line] of lines.entries()) {
      if (!tagRanges(line, query.tags).length) continue;
      count++;
      if (snippets.length < MAX_SNIPPETS) {
        const shown = plainLine(line);
        snippets.push({ line: index, ...cut(shown, tagRanges(shown, query.tags)) });
      }
    }
  }
  if (snippets.length) return { snippets, count };
  for (let index = bodyStart(lines); index < lines.length; index++) {
    const shown = plainLine(lines[index] ?? '');
    if (shown) return { snippets: [{ line: index, ...cut(shown, []) }], count: 0 };
  }
  return { snippets: [], count: 0 };
}

/** Whether a note passes a query's filters, which need no text. */
export function passesFilters(query: SearchQuery, rel: string, facts: NoteFacts | undefined) {
  const path = rel.toLowerCase();
  const title = noteTitle(rel).toLowerCase();
  if (!query.paths.every((part) => path.includes(part))) return false;
  if (!query.files.every((part) => title.includes(part))) return false;
  const { without } = query;
  if (without.paths.some((part) => path.includes(part))) return false;
  if (without.files.some((part) => title.includes(part))) return false;
  const tags = (facts?.tags ?? []).map((tag) => tag.toLowerCase());
  const hasTag = (wanted: string) =>
    tags.some((tag) => tag === wanted || tag.startsWith(`${wanted}/`));
  return query.tags.every(hasTag) && !without.tags.some(hasTag);
}

/** Whether a note answers a query at all, without the work of finding lines to show. */
export function noteMatches(
  query: SearchQuery,
  rel: string,
  text: string | null,
  facts: NoteFacts | undefined,
): boolean {
  if (!passesFilters(query, rel, facts)) return false;
  const wanted = wantedTerms(query);
  const excluded = query.terms.filter((term) => !wanted.includes(term));
  const lowerText = text?.toLowerCase();
  if (excluded.some((term) => lowerText?.includes(term.slice(1)))) return false;
  // Every word has to appear somewhere: in the note's name or its text.
  const title = noteTitle(rel).toLowerCase();
  return wanted.every((term) => title.includes(term) || lowerText?.includes(term));
}

/** A note's hit for a query, or null. `text` is null when it couldn't be read. */
export function matchNote(
  query: SearchQuery,
  rel: string,
  text: string | null,
  facts: NoteFacts | undefined,
): SearchHit | null {
  if (!noteMatches(query, rel, text, facts)) return null;
  const wanted = wantedTerms(query);
  if (text === null) return { rel, snippets: [], count: 0 };
  if (!wanted.length) return { rel, ...contextOf(query, text) };

  const snippets: Snippet[] = [];
  let count = 0;
  const lines = text.split('\n');
  for (const [index, line] of lines.entries()) {
    const ranges = rangesIn(line, wanted);
    if (!ranges.length) continue;
    count++;
    if (snippets.length < MAX_SNIPPETS) {
      // A match in the markup itself, like a link's address, needs the markup to be shown.
      const plain = plainLine(line);
      const shown = rangesIn(plain, wanted).length ? plain : line.trim();
      snippets.push({ line: index, ...cut(shown, rangesIn(shown, wanted)) });
    }
  }
  return { rel, snippets, count };
}

const SLICE_MS = 8;

const nextSlice = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export interface SearchRun {
  query: SearchQuery;
  /** The notes, in the order to look through. */
  notes: readonly string[];
  textOf: (rel: string) => string | null;
  factsOf: (rel: string) => NoteFacts | undefined;
  /** Called with everything found so far, a few at a time as it's found. */
  onHits: (hits: readonly SearchHit[], searched: number) => void;
  isCancelled: () => boolean;
}

export async function runSearch(run: SearchRun): Promise<void> {
  const hits: SearchHit[] = [];
  let reported = 0;
  let sliceStart = performance.now();
  for (const [index, rel] of run.notes.entries()) {
    if (run.isCancelled()) return;
    const hit = matchNote(run.query, rel, run.textOf(rel), run.factsOf(rel));
    if (hit) hits.push(hit);
    if (performance.now() - sliceStart > SLICE_MS) {
      if (hits.length !== reported) {
        reported = hits.length;
        run.onHits([...hits], index + 1);
      }
      await nextSlice();
      sliceStart = performance.now();
    }
  }
  if (!run.isCancelled()) run.onHits([...hits], run.notes.length);
}
