import { describe, expect, it } from 'vitest';

import { DEFAULT_CAPTION_STYLE } from '../model/create';
import { captionValues, wrapText } from './draw';

/** Every letter and space ten pixels wide. */
const measure = (line: string) => line.length * 10;

describe('caption wrapping', () => {
  it('breaks lines between words to fit the width', () => {
    expect(wrapText('the quick brown fox', 100, measure)).toBe('the quick\nbrown fox');
    expect(wrapText('one\ntwo  three', 1000, measure)).toBe('one\ntwo three');
  });

  it('gives a word too long to fit a line of its own', () => {
    expect(wrapText('a extraordinarily b', 50, measure)).toBe('a\nextraordinarily\nb');
  });
});

describe('caption layout', () => {
  const size = { width: 1280, height: 720 };

  it('sizes captions to the picture height', () => {
    const values = captionValues(DEFAULT_CAPTION_STYLE, 'Hi', size);
    expect(values.size).toBeCloseTo((DEFAULT_CAPTION_STYLE.size * 720) / 1080);
  });

  it('sits the margin in from the bottom or top edge', () => {
    const bottom = captionValues(DEFAULT_CAPTION_STYLE, 'Hi', size);
    const top = captionValues({ ...DEFAULT_CAPTION_STYLE, placement: 'top' }, 'Hi', size);
    const [bx = 0, by = 0] = bottom.position as number[];
    const [, ty = 0] = top.position as number[];
    expect(bx).toBe(640);
    expect(by).toBeGreaterThan(size.height / 2);
    expect(ty).toBeLessThan(size.height / 2);
    // Mirror images of each other about the middle.
    expect(by + ty).toBeCloseTo(size.height);
  });

  it('lines up left and right captions with the wrapped width', () => {
    const left = captionValues({ ...DEFAULT_CAPTION_STYLE, align: 'left' }, 'Hi', size);
    const right = captionValues({ ...DEFAULT_CAPTION_STYLE, align: 'right' }, 'Hi', size);
    expect((left.position as number[])[0]).toBeCloseTo(128);
    expect((right.position as number[])[0]).toBeCloseTo(1152);
  });
});
