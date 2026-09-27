import { describe, expect, it } from 'vitest';

import type { TextSpec } from '../engine/document';
import { layoutText, pointsToPixels } from './text';

const spec = (patch: Partial<TextSpec>): TextSpec => ({
  text: 'Hello',
  font: 'sans-serif',
  size: 10,
  weight: 400,
  italic: false,
  underline: false,
  color: { r: 0, g: 0, b: 0 },
  align: 'left',
  lineHeight: 1.2,
  tracking: 0,
  x: 0,
  y: 0,
  boxWidth: null,
  antialias: true,
  ...patch,
});

/** Every character is 10 pixels wide. */
const measure = (text: string): number => text.length * 10;

describe('laying out type', () => {
  it('converts points to pixels by resolution', () => {
    expect(pointsToPixels(12, 72)).toBe(12);
    expect(pointsToPixels(12, 144)).toBe(24);
  });

  it('stacks lines and hangs point text from its anchor', () => {
    const layout = layoutText(spec({ text: 'ab\nabcd', align: 'center' }), 10, measure);
    expect(layout.width).toBe(40);
    expect(layout.height).toBe(24);
    expect(layout.lines.map((l) => [l.x, l.y])).toEqual([
      [-10, 0],
      [-20, 12],
    ]);
    const right = layoutText(spec({ text: 'abc', align: 'right' }), 10, measure);
    expect(right.lines[0]?.x).toBe(-30);
  });

  it('wraps words inside a box', () => {
    const layout = layoutText(spec({ text: 'one two three four', boxWidth: 90 }), 10, measure);
    expect(layout.lines.map((l) => l.text)).toEqual(['one two', 'three', 'four']);
    expect(layout.left).toBe(0);
    expect(layout.width).toBe(90);
    const centred = layoutText(
      spec({ text: 'one two', boxWidth: 90, align: 'center' }),
      10,
      measure,
    );
    expect(centred.lines[0]?.x).toBe(10);
  });

  it('keeps a long word on its own line and blank lines', () => {
    const layout = layoutText(spec({ text: 'extraordinary\n\nx', boxWidth: 50 }), 10, measure);
    expect(layout.lines.map((l) => l.text)).toEqual(['extraordinary', '', 'x']);
  });
});
