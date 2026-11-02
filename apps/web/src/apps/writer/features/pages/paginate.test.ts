import { describe, expect, it } from 'vitest';

import { paginate, type FlowBlock } from './paginate';

// Pages hold 100px of text and start every 200px.
const geometry = { contentHeight: 100, pitch: 200 };

/** Stacks paragraphs of 20px lines, 10px apart, from the top of the page. */
function flow(
  ...specs: (number | ({ lines: number } & Omit<FlowBlock, 'top' | 'bottom' | 'lines'>))[]
) {
  let y = 0;
  return specs.map((spec) => {
    const { lines: count, ...props } = typeof spec === 'number' ? { lines: spec } : spec;
    const top = y;
    const lines = Array.from({ length: count }, (_, k) => ({
      top: top + k * 20,
      bottom: top + (k + 1) * 20,
    }));
    y = top + count * 20 + 10;
    return { top, bottom: top + count * 20, lines: () => lines, ...props } satisfies FlowBlock;
  });
}

const cuts = (blocks: FlowBlock[]) =>
  paginate(blocks, geometry).map(({ block, line }) => [block, line]);

describe('paginate', () => {
  it('keeps a short document on one page', () => {
    expect(paginate(flow(2, 1), geometry)).toEqual([]);
  });

  it('carries a paragraph over between lines', () => {
    // 0–40, 50–130: the second paragraph's fifth line reaches 130.
    expect(cuts(flow(2, 4))).toEqual([[1, 2]]);
  });

  it('pushes what follows a break down to the next page', () => {
    const [cut] = paginate(flow(2, 4), geometry);
    // Line 2 of the second paragraph starts at 90 and moves to 200.
    expect(cut).toMatchObject({ top: 90, page: 1, shift: 110 });
  });

  it('moves a paragraph whole when it cannot split', () => {
    const blocks = flow(3, 3);
    delete (blocks[1] as FlowBlock).lines;
    expect(cuts(blocks)).toEqual([[1, 0]]);
  });

  it('never leaves one line alone at the foot of a page', () => {
    // The second paragraph's first line ends at 100; its second would not fit.
    expect(cuts(flow({ lines: 3 }, { lines: 3, widowControl: true }))).toEqual([[1, 0]]);
    expect(cuts(flow({ lines: 3 }, { lines: 3 }))).toEqual([[1, 1]]);
  });

  it('never leaves one line alone at the top of a page', () => {
    // 0–100 would leave line 5 of 6 alone on the next page.
    expect(cuts(flow({ lines: 6, widowControl: true }))).toEqual([[0, 4]]);
    expect(cuts(flow({ lines: 6 }))).toEqual([[0, 5]]);
  });

  it('keeps the lines of a paragraph together', () => {
    expect(cuts(flow(2, { lines: 4, keepLines: true }))).toEqual([[1, 0]]);
  });

  it('keeps a heading with the paragraph after it', () => {
    // A heading at 50–70 whose paragraph (80–) cannot start on the page.
    const blocks = flow(2, { lines: 1, keepNext: true }, { lines: 2, keepLines: true });
    expect(cuts(blocks)).toEqual([[1, 0]]);
  });

  it('breaks inside a keep chain that runs back to the top of the page', () => {
    const blocks = flow({ lines: 3, keepNext: true }, { lines: 3, keepLines: true });
    expect(cuts(blocks)).toEqual([[1, 0]]);
  });

  it('starts a page before a paragraph that asks for it', () => {
    expect(cuts(flow(1, { lines: 1, pageBreakBefore: true }))).toEqual([[1, 0]]);
  });

  it('starts a page after a manual page break', () => {
    expect(cuts(flow({ lines: 1, breakAfter: true }, 1, 1))).toEqual([[1, 0]]);
  });

  it('does not add an empty page for a break already at the top', () => {
    expect(cuts(flow({ lines: 1, pageBreakBefore: true }))).toEqual([]);
  });

  it('splits a long paragraph over several pages', () => {
    const breaks = paginate(flow(12), geometry);
    expect(breaks.map((cut) => [cut.line, cut.page])).toEqual([
      [5, 1],
      [10, 2],
    ]);
    expect(breaks[1]?.shift).toBe(200 - 100);
  });

  it('lets a block taller than a page overflow rather than loop', () => {
    const blocks = flow(1, 7, 1);
    delete (blocks[1] as FlowBlock).lines;
    expect(cuts(blocks)).toEqual([
      [1, 0],
      [2, 0],
    ]);
  });

  describe('with a table', () => {
    /** A table of 40px rows from `top`. */
    const table = (rows: number, top: number, repeat?: FlowBlock['repeat']): FlowBlock => ({
      top,
      bottom: top + rows * 40,
      lines: () =>
        Array.from({ length: rows }, (_, row) => ({
          top: top + row * 40,
          bottom: top + (row + 1) * 40,
        })),
      ...(repeat ? { repeat } : {}),
    });

    it('cuts between rows', () => {
      expect(cuts([table(6, 0)])).toEqual([
        [0, 2],
        [0, 4],
      ]);
    });

    it('leaves room on the next page for the repeated header', () => {
      // Each later page holds the header and one row.
      const breaks = paginate([table(5, 0, { rows: 1, height: 40 })], geometry);
      expect(breaks.map(({ line }) => line)).toEqual([2, 3, 4]);
      expect(breaks[0]?.top).toBe(40);
    });

    it('never leaves a header row alone at the foot of a page', () => {
      const room = geometry.contentHeight;
      const before: FlowBlock = { top: 0, bottom: room - 50 };
      const breaks = paginate(
        [before, table(3, room - 50, { rows: 1, height: 40 })],
        geometry,
      );
      expect(breaks[0]).toMatchObject({ block: 1, line: 0 });
    });
  });

  describe('with footnotes', () => {
    // A 10px separator above the notes at the foot of each page.
    const noted = { ...geometry, noteSeparator: 10 };
    const noteCuts = (blocks: FlowBlock[]) =>
      paginate(blocks, noted).map(({ block, line }) => [block, line]);

    /** Refers to `height` of footnotes from line `line` of block `index`. */
    function note(blocks: FlowBlock[], index: number, line: number, height: number) {
      const block = blocks[index];
      const target = block?.lines?.()[line];
      if (target) target.notes = (target.notes ?? 0) + height;
      if (block) block.notes = (block.notes ?? 0) + height;
      return blocks;
    }

    it('leaves room for the notes referred to on the page', () => {
      // 30px of the page go to a note from the first line: 50–90 no longer fits.
      expect(noteCuts(note(flow(2, 2), 0, 0, 20))).toEqual([[1, 1]]);
    });

    it('moves a line to the next page when its note would not fit', () => {
      // Line 2 of the second paragraph ends at 90; with its note, at 130.
      expect(noteCuts(note(flow(2, 2), 1, 1, 30))).toEqual([[1, 1]]);
    });

    it('counts the separator once on each page', () => {
      const blocks = flow(1, 1, 1);
      for (const index of [0, 1, 2]) note(blocks, index, 0, 3);
      expect(noteCuts(blocks)).toEqual([]);
    });
  });
});
