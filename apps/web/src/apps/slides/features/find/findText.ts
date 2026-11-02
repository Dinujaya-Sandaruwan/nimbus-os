/** Finding and replacing words in the text on a deck's slides, across runs of different formatting. */
import type { Deck, Run, Slide, SlideElement, TextBody } from '../../shared/model/types';

export interface FindOptions {
  query: string;
  matchCase: boolean;
  wholeWord: boolean;
}

export interface Match {
  slideId: string;
  /** The top-level thing on the slide the words are in. */
  elementId: string;
  /** The nth text body found in that element. */
  body: number;
  para: number;
  start: number;
  end: number;
}

function pattern({ query, matchCase, wholeWord }: FindOptions): RegExp | null {
  if (!query) return null;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    wholeWord ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped,
    matchCase ? 'gu' : 'giu',
  );
}

/** Each text body in an element, with what puts a changed copy back. */
function bodiesOf(element: SlideElement): TextBody[] {
  switch (element.kind) {
    case 'shape':
      return element.text ? [element.text] : [];
    case 'table':
      return element.rows.flatMap((row) => row.cells.map((cell) => cell.text));
    case 'group':
      return element.children.flatMap(bodiesOf);
    default:
      return [];
  }
}

/** The element with each of its text bodies changed. */
function mapBodies(
  element: SlideElement,
  change: (text: TextBody, index: number) => TextBody,
  counter = { at: 0 },
): SlideElement {
  switch (element.kind) {
    case 'shape':
      return element.text ? { ...element, text: change(element.text, counter.at++) } : element;
    case 'table':
      return {
        ...element,
        rows: element.rows.map((row) => ({
          ...row,
          cells: row.cells.map((cell) => ({ ...cell, text: change(cell.text, counter.at++) })),
        })),
      };
    case 'group':
      return {
        ...element,
        children: element.children.map((child) => mapBodies(child, change, counter)),
      };
    default:
      return element;
  }
}

const paraText = (runs: readonly Run[]) => runs.map((run) => run.text).join('');

export function findMatches(deck: Deck, options: FindOptions): Match[] {
  const regex = pattern(options);
  if (!regex) return [];
  const matches: Match[] = [];
  for (const slide of deck.slides) {
    for (const element of slide.elements) {
      bodiesOf(element).forEach((text, body) => {
        text.paras.forEach((para, index) => {
          for (const found of paraText(para.runs).matchAll(regex)) {
            matches.push({
              slideId: slide.id,
              elementId: element.id,
              body,
              para: index,
              start: found.index,
              end: found.index + found[0].length,
            });
          }
        });
      });
    }
  }
  return matches;
}

/** Runs with a stretch of their text replaced, which takes on the first replaced letter's format. */
export function spliceRuns(runs: readonly Run[], start: number, end: number, text: string): Run[] {
  const out: Run[] = [];
  let at = 0;
  let placed = false as boolean;
  for (const run of runs) {
    const from = at;
    const to = at + run.text.length;
    at = to;
    if (to <= start || from >= end) {
      // An empty stretch at this run's very start still lands in the right place below.
      out.push(run);
      continue;
    }
    const before = run.text.slice(0, Math.max(0, start - from));
    const after = run.text.slice(Math.max(0, end - from));
    const middle = placed ? '' : text;
    placed = true;
    const joined = before + middle + after;
    if (joined) out.push({ ...run, text: joined });
  }
  return out;
}

function replaceInSlide(slide: Slide, matches: readonly Match[], replacement: string): Slide {
  return {
    ...slide,
    elements: slide.elements.map((element) => {
      const mine = matches.filter((match) => match.elementId === element.id);
      if (!mine.length) return element;
      return mapBodies(element, (text, body) => {
        const here = mine.filter((match) => match.body === body);
        if (!here.length) return text;
        return {
          ...text,
          paras: text.paras.map((para, index) => {
            // From the end backwards, so earlier matches' places hold still.
            const within = here
              .filter((match) => match.para === index)
              .sort((a, b) => b.start - a.start);
            const runs = within.reduce(
              (now, match) => spliceRuns(now, match.start, match.end, replacement),
              para.runs,
            );
            return within.length ? { ...para, runs } : para;
          }),
        };
      });
    }),
  };
}

export function replaceMatches(deck: Deck, matches: readonly Match[], replacement: string): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => {
      const mine = matches.filter((match) => match.slideId === slide.id);
      return mine.length ? replaceInSlide(slide, mine, replacement) : slide;
    }),
  };
}
