/** What File › Print and File › Export put on each sheet of paper. */
import type { Deck, Slide } from '../../shared/model/types';

export type PrintLayout = 'slides' | 'notes' | 'handout2' | 'handout3' | 'handout6';
export type PrintRange = 'all' | 'current';

export interface PrintOptions {
  layout: PrintLayout;
  range: PrintRange;
  hidden: boolean;
}

export const DEFAULT_OPTIONS: PrintOptions = { layout: 'slides', range: 'all', hidden: false };

export const LAYOUTS: [PrintLayout, string][] = [
  ['slides', 'Full Page Slides'],
  ['notes', 'Notes Pages'],
  ['handout2', 'Handouts, 2 Slides per Page'],
  ['handout3', 'Handouts, 3 Slides with Lines'],
  ['handout6', 'Handouts, 6 Slides per Page'],
];

export const RANGES: [PrintRange, string][] = [
  ['all', 'All Slides'],
  ['current', 'Current Slide'],
];

export interface NumberedSlide {
  slide: Slide;
  number: number;
}

export interface Sheet {
  slides: NumberedSlide[];
}

/** A sheet's size in CSS pixels, and how many points of PDF page each pixel takes. */
export interface Paper {
  width: number;
  height: number;
  pointsPerPixel: number;
}

const PER_SHEET: Record<PrintLayout, number> = {
  slides: 1,
  notes: 1,
  handout2: 2,
  handout3: 3,
  handout6: 6,
};

/** Letter at 96 dpi, for anything that isn't a slide filling its page. */
const LETTER = { width: 816, height: 1056, pointsPerPixel: 0.75 };

export function paperFor(deck: Deck, layout: PrintLayout): Paper {
  return layout === 'slides'
    ? { width: deck.size.w, height: deck.size.h, pointsPerPixel: 1 }
    : LETTER;
}

export function sheetsFor(deck: Deck, options: PrintOptions, currentId: string | null): Sheet[] {
  const numbered = deck.slides.map((slide, index) => ({ slide, number: index + 1 }));
  const chosen = numbered.filter(({ slide }) =>
    options.range === 'current' ? slide.id === currentId : options.hidden || !slide.hidden,
  );
  const size = PER_SHEET[options.layout];
  const sheets: Sheet[] = [];
  for (let at = 0; at < chosen.length; at += size)
    sheets.push({ slides: chosen.slice(at, at + size) });
  return sheets;
}
