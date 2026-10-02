import type { PdfFont } from './fonts';

/**
 * A PDF's pages hold positioned pieces of text, not paragraphs. These
 * put the pieces back into lines and the lines into paragraphs, as
 * Word's PDF Reflow does: a line joins the one above when it follows at
 * the same spacing and the line above was full (the first word here
 * wouldn't have fit on it). Repeated page headers and footers are left
 * out, as is text turned on its side.
 */

/** A piece of text on a page, in points from the page's top left, at its baseline. */
export interface PdfItem {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  font: PdfFont;
}

export interface PdfPage {
  width: number;
  height: number;
  items: readonly PdfItem[];
}

/** Text in one font and size. A tab stands for a wide gap within a line. */
export interface PdfSpan {
  text: string;
  size: number;
  font: PdfFont;
}

export interface PdfLine {
  page: number;
  y: number;
  left: number;
  right: number;
  size: number;
  spans: PdfSpan[];
}

export interface PdfParagraph {
  lines: PdfLine[];
  align: 'left' | 'center' | 'right' | 'justify';
  /** Points from the text's left edge to the lines after the first. */
  indentLeft: number;
  /** The first line's indent from the others. */
  indentFirst: number;
  /** Baseline to baseline between its lines, or a line's height when it has one. */
  line: number;
  spaceBefore: number;
  /** Starts a page the page before didn't fill. */
  pageBreakBefore: boolean;
  /** 0 to 2 for text set larger than the body text, as headings are. */
  outlineLevel: number | null;
}

export interface PdfLayout {
  paragraphs: PdfParagraph[];
  /** The text's extent on the page, as margins. */
  margins: { top: number; bottom: number; left: number; right: number } | null;
}

/** Baselines closer than this, in font sizes, are one line. */
const SAME_LINE = 0.4;
/** A gap wider than this, in font sizes, is a tab. */
const TAB_GAP = 2;
/** A gap wider than this, in font sizes, is a space. */
const SPACE_GAP = 0.15;
/** A line further below the last than this, in font sizes, starts a new paragraph. */
const MAX_PITCH = 1.7;
const LIST_MARKER = /^\s*([•●▪◦○■□◆❖➢✓–-]|\(?(\d+|[a-zA-Z]|[ivxIVX]+)[.)])\s/;

const textOf = (line: PdfLine): string => line.spans.map((span) => span.text).join('');
const lastChar = (line: PdfLine): string => textOf(line).slice(-1);
const sameFont = (a: PdfSpan, b: { size: number; font: PdfFont }) =>
  a.size === b.size &&
  a.font.family === b.font.family &&
  a.font.bold === b.font.bold &&
  a.font.italic === b.font.italic;

function appendItem(line: PdfLine, item: PdfItem, separator: string): void {
  const last = line.spans.at(-1);
  if (last && sameFont(last, item)) last.text += separator + item.text;
  else {
    if (last && separator) last.text += separator;
    line.spans.push({ text: item.text, size: item.size, font: item.font });
  }
  line.right = Math.max(line.right, item.x + item.width);
  line.size = Math.max(line.size, item.size);
}

/** A line's pieces, left to right, with spaces and tabs for the gaps between them. */
function makeLine(page: number, items: PdfItem[]): PdfLine {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const first = sorted[0];
  const line: PdfLine = {
    page,
    y: first ? first.y : 0,
    left: first ? first.x : 0,
    right: first ? first.x : 0,
    size: 0,
    spans: [],
  };
  // The baseline of the text most of the line is in, not of a superscript.
  let widest = 0;
  for (const item of sorted) {
    const gap = item.x - line.right;
    const before = textOf(line);
    let separator = '';
    if (before && gap > TAB_GAP * item.size) separator = '\t';
    else if (before && gap > SPACE_GAP * item.size && !/\s$/.test(before) && !/^\s/.test(item.text))
      separator = ' ';
    appendItem(line, item, separator);
    if (item.width > widest) {
      widest = item.width;
      line.y = item.y;
    }
  }
  return line;
}

/** The page's lines, in the order the page draws them. */
export function pageLines(page: PdfPage, index: number): PdfLine[] {
  const lines: PdfLine[] = [];
  let current: PdfItem[] = [];
  let baseline = 0;
  let size = 0;
  for (const item of page.items) {
    if (!item.text || item.size <= 0) continue;
    if (!/\S/.test(item.text) && !current.length) continue;
    if (current.length && Math.abs(item.y - baseline) <= SAME_LINE * Math.max(item.size, size)) {
      current.push(item);
      size = Math.max(size, item.size);
      continue;
    }
    if (current.length) lines.push(makeLine(index, current));
    current = [item];
    baseline = item.y;
    size = item.size;
  }
  if (current.length) lines.push(makeLine(index, current));
  return lines.filter((line) => /\S/.test(textOf(line)));
}

/**
 * Lines at the very top or bottom of a page repeated on most pages, page
 * numbers included, are the page's header or footer.
 */
export function runningLines(lines: readonly PdfLine[], pages: readonly PdfPage[]): Set<PdfLine> {
  const running = new Set<PdfLine>();
  if (pages.length < 2) return running;
  const byKey = new Map<string, PdfLine[]>();
  for (const line of lines) {
    const height = pages[line.page]?.height ?? 0;
    const zone = line.y < height * 0.12 ? 'top' : line.y > height * 0.88 ? 'bottom' : null;
    if (!zone) continue;
    const key = `${zone}:${textOf(line).replace(/\d+/g, '#').replace(/\s+/g, ' ').trim()}`;
    byKey.set(key, [...(byKey.get(key) ?? []), line]);
  }
  const needed = Math.max(2, Math.ceil(pages.length / 2));
  for (const group of byKey.values()) {
    if (new Set(group.map((line) => line.page)).size >= needed)
      for (const line of group) running.add(line);
  }
  return running;
}

/** The size most of the text is set in. */
function bodySize(lines: readonly PdfLine[]): number {
  const weights = new Map<number, number>();
  for (const line of lines)
    for (const span of line.spans) {
      const size = Math.round(span.size * 2) / 2;
      weights.set(size, (weights.get(size) ?? 0) + span.text.length);
    }
  let best = 11;
  let most = 0;
  for (const [size, weight] of weights)
    if (weight > most) {
      best = size;
      most = weight;
    }
  return best;
}

interface Column {
  left: number;
  right: number;
  /** The lowest baseline on any page, where a full page's text ends. */
  bottom: number;
}

type Lines = [PdfLine, ...PdfLine[]];

/** Whether a page ends with `line` well above where full pages end. */
const endsEarly = (line: PdfLine, column: Column) => line.y < column.bottom - 3 * line.size;

/** Whether `next` carries on the paragraph ending with `last`. */
function continues(
  paragraph: readonly PdfLine[],
  next: PdfLine,
  column: Column,
  sameSpacing: number | null,
): boolean {
  const last = paragraph.at(-1);
  if (!last) return false;
  if (Math.abs(last.size - next.size) > 0.1 * Math.max(last.size, next.size)) return false;
  if (LIST_MARKER.test(textOf(next))) return false;
  if (next.page === last.page) {
    const pitch = next.y - last.y;
    if (pitch <= 0 || pitch > MAX_PITCH * last.size) return false;
    if (sameSpacing !== null && Math.abs(pitch - sameSpacing) > 0.15 * sameSpacing + 0.5)
      return false;
  } else if (endsEarly(last, column)) return false;
  // Lines after the second line up with it.
  const second = paragraph[1];
  if (second && Math.abs(next.left - second.left) > 2) return false;
  // The line above was full: the first word here wouldn't have fitted at its end.
  const text = textOf(next).trimStart();
  const word = /^\S+/.exec(text)?.[0] ?? '';
  const charWidth = (next.right - next.left) / Math.max(1, textOf(next).length);
  return last.right + charWidth * (word.length + 1) > column.right - 1;
}

function alignment(lines: readonly PdfLine[], column: Column): PdfParagraph['align'] {
  const width = column.right - column.left;
  const center = (column.left + column.right) / 2;
  const ends = lines.slice(0, -1);
  const first = lines[0];
  if (!first) return 'left';
  const size = first.size;
  if (
    lines.every(
      (line) =>
        line.left > column.left + size &&
        Math.abs((line.left + line.right) / 2 - center) < Math.max(3, size / 2),
    )
  )
    return 'center';
  if (
    lines.length === 1 &&
    first.left > column.left + width * 0.3 &&
    column.right - first.right < 2
  )
    return 'right';
  if (ends.length >= 2 && ends.every((line) => column.right - line.right < 1)) return 'justify';
  return 'left';
}

const round = (value: number) => Math.round(value * 2) / 2;
const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

export function layout(pages: readonly PdfPage[]): PdfLayout {
  const all = pages.flatMap((page, index) => pageLines(page, index));
  const running = runningLines(all, pages);
  const lines = all.filter((line) => !running.has(line));
  if (!lines.length) return { paragraphs: [], margins: null };

  const body = bodySize(lines);
  const top = Math.min(...lines.map((line) => line.y - line.size));
  const page = pages[0];
  const column: Column = {
    left: Math.min(...lines.map((line) => line.left)),
    right: Math.max(...lines.map((line) => line.right)),
    // A page's text reaches as far from its foot as from its head, when no page is full.
    bottom: Math.max(...lines.map((line) => line.y), (page?.height ?? 0) - top - body * 0.5),
  };

  // Lines into paragraphs.
  const groups: Lines[] = [];
  for (const line of lines) {
    const current = groups.at(-1);
    const [a, b] = current ?? [];
    const spacing = a && b?.page === a.page ? b.y - a.y : null;
    if (current && continues(current, line, column, spacing)) current.push(line);
    else groups.push([line]);
  }

  const headingSizes = [
    ...new Set(
      groups
        .filter((group) => group.length <= 2 && textOf(group[0]).length <= 150)
        .map((group) => round(group[0].size))
        .filter((size) => size >= body * 1.15),
    ),
  ]
    .sort((a, b) => b - a)
    .slice(0, 3);

  const paragraphs = groups.map((group, index): PdfParagraph => {
    const first = group[0];
    const rest = group[1];
    const previous = groups[index - 1]?.at(-1);
    const pitches = group
      .slice(1)
      .map((next, i) => next.y - (group[i]?.y ?? next.y))
      .filter((pitch) => pitch > 0);
    const line = pitches.length ? round(median(pitches)) : round(first.size * 1.2);
    const align = alignment(group, column);
    const indented = align === 'left' || align === 'justify';
    const left = rest ? rest.left : first.left;
    const size = round(first.size);
    return {
      lines: group,
      align,
      indentLeft: indented ? Math.max(0, round(left - column.left)) : 0,
      indentFirst: indented && rest ? round(first.left - rest.left) : 0,
      line,
      spaceBefore:
        previous?.page === first.page ? Math.max(0, round(first.y - previous.y - line)) : 0,
      pageBreakBefore: !!previous && previous.page !== first.page && endsEarly(previous, column),
      outlineLevel:
        group.length <= 2 && headingSizes.includes(size) ? headingSizes.indexOf(size) : null,
    };
  });

  return {
    paragraphs,
    margins: page
      ? {
          top: Math.max(18, round(top)),
          bottom: Math.max(18, round(page.height - column.bottom - body * 0.5)),
          left: Math.max(18, round(column.left)),
          right: Math.max(18, round(page.width - column.right)),
        }
      : null,
  };
}

/** Where a line ends, for joining it to the next: a hyphen or space is kept as it is. */
export const joiner = (line: PdfLine): string => (/[-\s]/.test(lastChar(line)) ? '' : ' ');
