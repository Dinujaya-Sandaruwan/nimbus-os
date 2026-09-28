import { describe, expect, it } from 'vitest';

import { layoutText, type TextStyle } from './layout';

/** Every letter 10 pixels wide. */
const measure = (line: string) => line.length * 10;
const style: TextStyle = { size: 100, tracking: 0, leading: 0, align: 'left' };

describe('layoutText', () => {
  it('stacks lines around the anchor and aligns them to it', () => {
    const block = layoutText('abcd\nab', { ...style, align: 'center' }, measure);
    expect(block.lines.map((l) => [l.text, l.x, l.y, l.width])).toEqual([
      ['abcd', -20, -60, 40],
      ['ab', -10, 60, 20],
    ]);
    expect([block.left, block.top, block.width, block.height]).toEqual([-20, -120, 40, 240]);

    const right = layoutText('abcd\nab', { ...style, align: 'right' }, measure);
    expect(right.lines.map((l) => l.x)).toEqual([-40, -20]);
    expect(right.left).toBe(-40);
  });

  it('adds tracking between letters and leading between lines', () => {
    const block = layoutText('abc\nd', { ...style, tracking: 100, leading: 30 }, measure);
    // 100/1000 of a 100 px em is 10 px, after each letter but the last.
    expect(block.lines.map((l) => l.width)).toEqual([50, 10]);
    expect(block.lineHeight).toBe(150);
    expect(block.height).toBe(300);
  });

  it('keeps an empty line’s height so a new line shows up at once', () => {
    const block = layoutText('', style, measure);
    expect(block.lines).toHaveLength(1);
    expect([block.width, block.height]).toEqual([0, 120]);
  });
});
