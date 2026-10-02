import type { Margins, PageSetup } from './types';

/** Paper sizes Word offers, portrait, in points. */
export interface PaperSize {
  id: string;
  name: string;
  width: number;
  height: number;
}

export const PAPER_SIZES: PaperSize[] = [
  { id: 'letter', name: 'Letter', width: 612, height: 792 },
  { id: 'legal', name: 'Legal', width: 612, height: 1008 },
  { id: 'executive', name: 'Executive', width: 522, height: 756 },
  { id: 'tabloid', name: 'Tabloid', width: 792, height: 1224 },
  { id: 'a3', name: 'A3', width: 841.9, height: 1190.55 },
  { id: 'a4', name: 'A4', width: 595.3, height: 841.9 },
  { id: 'a5', name: 'A5', width: 419.55, height: 595.3 },
  { id: 'b5', name: 'B5 (JIS)', width: 515.9, height: 728.5 },
  { id: 'env10', name: 'Envelope #10', width: 297, height: 684 },
  { id: 'envdl', name: 'Envelope DL', width: 311.8, height: 623.6 },
];

/** The paper size matching a page, either way round, within a point. */
export function paperOf(page: Pick<PageSetup, 'width' | 'height'>): PaperSize | undefined {
  const short = Math.min(page.width, page.height);
  const long = Math.max(page.width, page.height);
  return PAPER_SIZES.find(
    (size) => Math.abs(size.width - short) < 1 && Math.abs(size.height - long) < 1,
  );
}

export interface MarginPreset {
  id: string;
  name: string;
  margins: Pick<Margins, 'top' | 'bottom' | 'left' | 'right'>;
  mirrored?: boolean;
}

export const MARGIN_PRESETS: MarginPreset[] = [
  { id: 'normal', name: 'Normal', margins: { top: 72, bottom: 72, left: 72, right: 72 } },
  { id: 'narrow', name: 'Narrow', margins: { top: 36, bottom: 36, left: 36, right: 36 } },
  { id: 'moderate', name: 'Moderate', margins: { top: 72, bottom: 72, left: 54, right: 54 } },
  { id: 'wide', name: 'Wide', margins: { top: 72, bottom: 72, left: 144, right: 144 } },
  {
    id: 'mirrored',
    name: 'Mirrored',
    margins: { top: 72, bottom: 72, left: 90, right: 72 },
    mirrored: true,
  },
  {
    id: 'office2003',
    name: 'Office 2003 Default',
    margins: { top: 72, bottom: 72, left: 90, right: 90 },
  },
];

/** Letter in the United States and Canada and a few others, A4 everywhere else. */
export function defaultPaper(
  locale = typeof navigator === 'undefined' ? 'en-US' : navigator.language,
): PaperSize {
  const letter = /-(US|CA|MX|PH|CL|CO|VE|GT|CR|PR)$/i.test(locale);
  const id = letter ? 'letter' : 'a4';
  return (
    PAPER_SIZES.find((size) => size.id === id) ?? {
      id: 'a4',
      name: 'A4',
      width: 595.3,
      height: 841.9,
    }
  );
}

export function defaultPageSetup(locale?: string): PageSetup {
  const paper = defaultPaper(locale);
  return {
    width: paper.width,
    height: paper.height,
    orientation: 'portrait',
    margins: { top: 72, bottom: 72, left: 72, right: 72, header: 36, footer: 36, gutter: 0 },
    columns: { count: 1, space: 36, separator: false },
    titlePage: false,
    evenAndOdd: false,
    vAlign: 'top',
    pageNumbers: { format: 'decimal' },
  };
}

/** Turns the page, swapping its sides and margins as Word does. */
export function withOrientation(page: PageSetup, orientation: PageSetup['orientation']): PageSetup {
  if (page.orientation === orientation) return page;
  const { top, bottom, left, right } = page.margins;
  return {
    ...page,
    orientation,
    width: page.height,
    height: page.width,
    margins:
      orientation === 'landscape'
        ? { ...page.margins, top: left, bottom: right, left: bottom, right: top }
        : { ...page.margins, top: right, bottom: left, left: top, right: bottom },
  };
}

/** Width of the text between the margins. */
export function textWidth(page: PageSetup): number {
  return page.width - page.margins.left - page.margins.right - page.margins.gutter;
}

export function textHeight(page: PageSetup): number {
  return page.height - page.margins.top - page.margins.bottom;
}
