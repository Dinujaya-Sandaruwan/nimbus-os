import { describe, expect, it } from 'vitest';

import { schema } from '../model/schema';

import { countText } from './count';
import { fitZoom, sliderToZoom, stepZoom, wheelZoom, zoomToSlider } from './zoom';

const p = (...texts: string[]) =>
  schema.nodes.paragraph.create(
    null,
    texts.map((text) => schema.text(text)),
  );

describe('countText', () => {
  const doc = schema.nodes.doc.create(null, [
    p('The quick  brown fox.'),
    schema.nodes.paragraph.create(),
    p('Jumps over'),
  ]);

  it('counts words, characters and non-empty paragraphs', () => {
    expect(countText(doc)).toEqual({
      words: 6,
      characters: 26,
      charactersWithSpaces: 31,
      paragraphs: 2,
    });
  });

  it('counts only the selected part', () => {
    // "quick  brown" inside the first paragraph.
    expect(countText(doc, 5, 17)).toMatchObject({ words: 2, characters: 10 });
  });

  it('counts a tab as a space between words', () => {
    const tabbed = schema.nodes.doc.create(null, [
      schema.nodes.paragraph.create(null, [
        schema.text('one'),
        schema.nodes.tab.create(),
        schema.text('two'),
      ]),
    ]);
    expect(countText(tabbed)).toMatchObject({ words: 2, characters: 6, charactersWithSpaces: 7 });
  });
});

describe('zoom', () => {
  it('puts 100% in the middle of the slider', () => {
    expect(zoomToSlider(1)).toBe(0.5);
    expect(zoomToSlider(0.1)).toBe(0);
    expect(zoomToSlider(5)).toBe(1);
    expect(sliderToZoom(0.25)).toBe(0.55);
    expect(sliderToZoom(0.75)).toBe(3);
  });

  it('snaps to 100% near the middle', () => {
    expect(sliderToZoom(0.51)).toBe(1);
  });

  it('steps to the next multiple of ten percent', () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1.23, 1)).toBe(1.3);
    expect(stepZoom(1.23, -1)).toBe(1.2);
    expect(stepZoom(0.1, -1)).toBe(0.1);
    expect(stepZoom(5, 1)).toBe(5);
  });

  it('steps by a wheel notch and scales smoothly by a pinch', () => {
    expect(wheelZoom(1.1, -100)).toBe(1.2);
    expect(wheelZoom(1.1, 100)).toBe(1);
    expect(wheelZoom(1, 3, 1)).toBe(0.9);
    expect(wheelZoom(1, -5)).toBe(1.05);
    expect(wheelZoom(1, 5)).toBe(0.95);
    expect(wheelZoom(1, 0)).toBe(1);
  });
});

describe('fitZoom', () => {
  const sheet = { width: 880, height: 1100 };

  it('fits the width, however tall the window', () => {
    expect(fitZoom('width', { width: 1320, height: 300 }, sheet)).toBe(1.5);
  });

  it('fits the whole page by whichever side is tighter', () => {
    expect(fitZoom('page', { width: 1320, height: 550 }, sheet)).toBe(0.5);
    expect(fitZoom('page', { width: 440, height: 2200 }, sheet)).toBe(0.5);
  });

  it('rounds down, so the sheet never overflows', () => {
    expect(fitZoom('width', { width: 879, height: 1100 }, sheet)).toBe(0.99);
  });

  it('stays within the zoom range', () => {
    expect(fitZoom('width', { width: 10, height: 10 }, sheet)).toBe(0.1);
  });
});
