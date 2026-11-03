import { afterEach, describe, expect, it } from 'vitest';

import { anchorOf, scrollToAnchor } from './scroll';

/** jsdom has no layout, so each block says where it sits in the page. */
function page(blocks: { line: number; top: number; height: number }[], scrollTop = 0) {
  const scroller = document.createElement('div');
  Object.defineProperty(scroller, 'clientHeight', { value: 600 });
  scroller.scrollTop = scrollTop;
  scroller.getBoundingClientRect = () => ({ top: 100, bottom: 700, height: 600 }) as DOMRect;
  for (const { line, top, height } of blocks) {
    const block = document.createElement('p');
    block.dataset.line = String(line);
    block.getBoundingClientRect = () => {
      const onScreen = 100 + top - scroller.scrollTop;
      return { top: onScreen, bottom: onScreen + height, height } as DOMRect;
    };
    scroller.append(block);
  }
  document.body.append(scroller);
  return scroller;
}

const NOTE = [
  { line: 0, top: 0, height: 100 },
  { line: 10, top: 500, height: 300 },
  { line: 20, top: 1000, height: 100 },
  { line: 30, top: 1500, height: 100 },
];

afterEach(() => {
  document.body.textContent = '';
});

describe('a place in a note being read', () => {
  it('is the top until scrolled', () => {
    expect(anchorOf(page(NOTE))).toBe('top');
    const scroller = page(NOTE, 900);
    scrollToAnchor(scroller, 'top');
    expect(scroller.scrollTop).toBe(0);
  });

  it('is the last block to start above the reading line', () => {
    expect(anchorOf(page(NOTE, 900))).toEqual({ line: 20, offset: 100 });
  });

  it('goes back to the same place', () => {
    const scroller = page(NOTE, 900);
    const anchor = anchorOf(scroller);
    scroller.scrollTop = 0;
    scrollToAnchor(scroller, anchor);
    expect(scroller.scrollTop).toBe(900);
  });

  it('finds a line partway through the block holding it', () => {
    const scroller = page(NOTE);
    scrollToAnchor(scroller, { line: 12, offset: 0 });
    // A fifth of the way from this block's start to the next's, but not past its end.
    expect(scroller.scrollTop).toBe(600);
  });

  it('ignores blocks that aren’t showing', () => {
    const scroller = page([...NOTE, { line: 12, top: 0, height: 0 }]);
    scrollToAnchor(scroller, { line: 14, offset: 0 });
    expect(scroller.scrollTop).toBe(700);
  });
});
