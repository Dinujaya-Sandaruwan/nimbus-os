/**
 * Word's page flow, free of the DOM. The document is laid out once as one
 * endless column (its "natural" layout); this decides where that column is
 * cut into pages, honouring keep-with-next, keep-lines-together, page break
 * before, manual page breaks and widow and orphan control, leaving room at
 * the foot of each page for the footnotes referred to on it. Lengths are CSS
 * pixels at 100% zoom, measured down from the top of the first page's text.
 */

export interface FlowLine {
  top: number;
  bottom: number;
  /** Height of the footnotes referred to on this line. */
  notes?: number;
}

export interface FlowBlock {
  top: number;
  bottom: number;
  /**
   * The block's line boxes, asked for only when it crosses the foot of a
   * page; a table's "lines" are its rows. Absent for blocks that never split.
   */
  lines?: () => FlowLine[];
  /** A table's header rows, drawn again at the top of each page it runs on to. */
  repeat?: { rows: number; height: number };
  keepNext?: boolean;
  keepLines?: boolean;
  pageBreakBefore?: boolean;
  widowControl?: boolean;
  /** A manual page break: what follows starts a page. */
  breakAfter?: boolean;
  /** Height of the footnotes referred to in the whole block. */
  notes?: number;
}

export interface PageGeometry {
  /** Height of the text area between the top and bottom margins. */
  contentHeight: number;
  /** From the top of one page to the top of the next, gap included. */
  pitch: number;
  /** Room above the footnotes, taken once on each page that has any. */
  noteSeparator?: number;
}

export interface PageBreak {
  block: number;
  /** The line that starts the new page, or 0 for the whole block. */
  line: number;
  /** Natural y where the new page's text begins. */
  top: number;
  /** The index of the page this break starts. */
  page: number;
  /** How far this break pushes what follows it down, past earlier breaks. */
  shift: number;
}

const EPSILON = 0.5;

export function paginate(
  blocks: FlowBlock[],
  { contentHeight, pitch, noteSeparator = 0 }: PageGeometry,
): PageBreak[] {
  const breaks: PageBreak[] = [];
  let page = 0;
  let pageTop = 0;
  let offset = 0;
  // Taken at the foot of this page by the footnotes referred to on it so far.
  let reserved = 0;

  /** The room `notes` more of footnotes take, the separator with the page's first. */
  const room = (notes = 0) => (notes > 0 ? notes + (reserved > 0 ? 0 : noteSeparator) : 0);
  /** Whether text reaching `bottom`, with `notes` more of footnotes, fits the page. */
  const fits = (bottom: number, notes?: number) =>
    bottom + room(notes) <= pageTop + contentHeight - reserved + EPSILON;

  const atPageTop = (top: number) => top <= pageTop + EPSILON;
  const topOf = (i: number) => blocks[i]?.top ?? 0;
  const keepsNext = (i: number) => blocks[i]?.keepNext === true;
  const breakAt = (block: number, line: number, top: number) => {
    page += 1;
    pageTop = top;
    reserved = 0;
    const next = page * pitch - top;
    breaks.push({ block, line, top, page, shift: next - offset });
    offset = next;
  };

  /**
   * Starts a page before block `i`, or before the paragraphs kept with it.
   * Returns the block to carry on from, or -1 when the block already opens
   * the page and cannot move.
   */
  const breakBefore = (i: number): number => {
    let start = i;
    while (start > 0 && keepsNext(start - 1) && !atPageTop(topOf(start - 1))) start -= 1;
    // A chain running back to the top of the page cannot be kept together.
    if (start < i && start > 0 && keepsNext(start - 1)) start = i;
    if (start < i && atPageTop(topOf(start))) start = i;
    if (atPageTop(topOf(start))) return -1;
    breakAt(start, 0, topOf(start));
    return start;
  };

  /** Cuts a block that runs past the foot between lines. */
  const split = (i: number, block: FlowBlock, lines: FlowLine[]): number => {
    const { repeat, widowControl } = block;
    let first = 0;
    for (;;) {
      // The first line that doesn't fit with its notes and those above it.
      let notes = 0;
      let k = -1;
      for (let index = first; index < lines.length; index += 1) {
        const line = lines[index];
        if (!line) break;
        const withLine = notes + (line.notes ?? 0);
        if (!fits(line.bottom, withLine)) {
          k = index;
          break;
        }
        notes = withLine;
      }
      if (k === -1) {
        reserved += room(notes);
        return i + 1;
      }
      if (k === first) {
        if (first === 0) {
          const resume = breakBefore(i);
          if (resume !== -1) return resume;
        }
        // A line taller than the page: it stays and overflows.
        k = first + 1;
        if (k >= lines.length) return i + 1;
      }
      // Header rows alone at the foot of a page say nothing: they go with the rows they head.
      if (repeat && first === 0 && k <= repeat.rows) {
        const resume = breakBefore(i);
        if (resume !== -1) return resume;
      }
      if (widowControl) {
        // Never leave the last line alone at the top of a page...
        if (lines.length - k === 1 && k - first > 1) k -= 1;
        // ...nor the first line alone at the foot of one.
        if (first === 0 && k === 1 && lines.length > 1) {
          const resume = breakBefore(i);
          if (resume !== -1) return resume;
        }
      }
      const line = lines[k];
      if (!line) return i + 1;
      // The page starts as far above the row as the repeated headers stand.
      breakAt(i, k, line.top - (repeat?.height ?? 0));
      first = k;
    }
  };

  let i = 0;
  for (let block = blocks[0]; block; block = blocks[i]) {
    const forced = block.pageBreakBefore === true || blocks[i - 1]?.breakAfter === true;
    if (forced && !atPageTop(block.top)) breakAt(i, 0, block.top);

    if (fits(block.bottom, block.notes)) {
      reserved += room(block.notes);
      i += 1;
      continue;
    }

    const lines = block.lines?.() ?? [];
    const whole =
      lines.length < 2 || (block.keepLines === true && block.bottom - block.top <= contentHeight);
    if (whole) {
      // Lay out again from the block that now opens a page.
      const resume = breakBefore(i);
      i = resume === -1 ? i + 1 : resume;
      continue;
    }
    i = split(i, block, lines);
  }
  return breaks;
}
