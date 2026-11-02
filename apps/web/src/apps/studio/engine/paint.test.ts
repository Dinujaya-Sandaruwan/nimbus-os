import { describe, expect, it } from 'vitest';

import { DEFAULT_DYNAMICS, DEFAULT_TIP, StrokeMask } from './brush';
import { gaussianBlur } from './filters/blur';
import { applyStroke, lazyFilter, smudgeDab, spongeCopy, toneCopy } from './paint';
import { createPixels, fillPixels, type Pixels } from './pixels';

const hardTip = { ...DEFAULT_TIP, size: 10, hardness: 1 };
const mouse = { ...DEFAULT_DYNAMICS, pressureSize: false };

function stroke(): StrokeMask {
  return new StrokeMask(40, 40, 0, 0, hardTip, mouse);
}

const at = (p: Pixels, x: number, y: number): number[] =>
  Array.from(p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4));

describe('painting', () => {
  const rect = { x: 0, y: 0, width: 40, height: 40 };

  it('paints colour, capped by opacity however much the stroke overlaps', () => {
    const original = fillPixels(createPixels(40, 40), 255, 255, 255);
    const result = createPixels(40, 40);
    const s = stroke();
    s.lineTo({ x: 5, y: 20, pressure: 1 });
    s.lineTo({ x: 35, y: 20, pressure: 1 });
    s.lineTo({ x: 5, y: 20, pressure: 1 });
    applyStroke(
      original,
      result,
      s,
      rect,
      { kind: 'color', color: { r: 0, g: 0, b: 0 }, mode: 'normal' },
      {
        opacity: 0.5,
        preserveAlpha: false,
      },
    );
    expect(at(result, 20, 20)).toEqual([128, 128, 128, 255]);
    expect(at(result, 20, 5)).toEqual([255, 255, 255, 255]);
    // The original is untouched.
    expect(at(original, 20, 20)).toEqual([255, 255, 255, 255]);
  });

  it('erases and respects locked transparency', () => {
    const original = fillPixels(createPixels(40, 40), 200, 0, 0);
    const result = createPixels(40, 40);
    const s = stroke();
    s.dab({ x: 20, y: 20, pressure: 1 });
    applyStroke(original, result, s, rect, { kind: 'erase' }, { opacity: 1, preserveAlpha: false });
    expect(at(result, 20, 20)[3]).toBe(0);
    const empty = createPixels(40, 40);
    applyStroke(
      empty,
      result,
      s,
      rect,
      { kind: 'color', color: { r: 0, g: 0, b: 255 }, mode: 'normal' },
      {
        opacity: 1,
        preserveAlpha: true,
      },
    );
    expect(at(result, 20, 20)).toEqual([0, 0, 0, 0]);
  });

  it('clones from an offset source', () => {
    const original = createPixels(40, 40);
    for (let x = 0; x < 20; x++) original.data.set([255, 0, 0, 255], (10 * 40 + x) * 4);
    const result = createPixels(40, 40);
    const s = stroke();
    s.dab({ x: 30, y: 10, pressure: 1 });
    applyStroke(
      original,
      result,
      s,
      rect,
      { kind: 'source', pixels: original, x: 20, y: 0, mode: 'normal' },
      {
        opacity: 1,
        preserveAlpha: false,
      },
    );
    expect(at(result, 30, 10)).toEqual([255, 0, 0, 255]);
  });

  it('reveals a filtered copy', () => {
    const original = fillPixels(createPixels(40, 40), 100, 100, 100);
    const lighter = toneCopy(original, true, 'midtones', 1);
    expect(at(lighter, 0, 0)[0]).toBeGreaterThan(100);
    expect(at(toneCopy(original, false, 'midtones', 1), 0, 0)[0]).toBeLessThan(100);
    const result = createPixels(40, 40);
    const s = stroke();
    s.dab({ x: 20, y: 20, pressure: 1 });
    applyStroke(
      original,
      result,
      s,
      rect,
      { kind: 'filtered', pixels: lighter },
      { opacity: 1, preserveAlpha: false },
    );
    expect(at(result, 20, 20)).toEqual(at(lighter, 20, 20));
    expect(at(result, 2, 2)).toEqual([100, 100, 100, 255]);
  });

  it('saturates and desaturates with the sponge', () => {
    const original = fillPixels(createPixels(1, 1), 200, 100, 100);
    const grey = spongeCopy(original, false, 1);
    expect(Math.abs((at(grey, 0, 0)[0] ?? 0) - (at(grey, 0, 0)[1] ?? 0))).toBeLessThan(30);
    const vivid = spongeCopy(original, true, 1);
    expect((at(vivid, 0, 0)[0] ?? 0) - (at(vivid, 0, 0)[1] ?? 0)).toBeGreaterThan(100);
  });

  it('smudges colour along the drag', () => {
    const pixels = fillPixels(createPixels(40, 40), 255, 255, 255);
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 20; x++) pixels.data.set([0, 0, 0, 255], (y * 40 + x) * 4);
    smudgeDab(pixels, { x: 15, y: 20 }, { x: 22, y: 20 }, 5, 1, 1);
    expect(at(pixels, 22, 20)[0]).toBe(0);
    expect(at(pixels, 35, 20)[0]).toBe(255);
  });
});

describe('lazyFilter', () => {
  it('matches filtering the whole buffer, only where a stroke went', () => {
    const original = createPixels(600, 400);
    for (let i = 0; i < original.data.length; i += 4) {
      original.data[i] = (i / 4) % 256;
      original.data[i + 1] = (i / 7) % 256;
      original.data[i + 3] = 255;
    }
    const filter = (part: Pixels): Pixels => gaussianBlur(part, 2);
    const whole = filter(original);
    let calls = 0;
    const lazy = lazyFilter(original, 8, (part) => {
      calls++;
      return filter(part);
    });
    lazy.prepare({ x: 250, y: 100, width: 20, height: 20 });
    expect(calls).toBe(2);
    for (const [x, y] of [
      [260, 110],
      [255, 105],
      [256, 110],
    ] as const) {
      const i = (y * 600 + x) * 4;
      // Within a level: the tile's blur only ever sees a cut-off tail.
      expect(Math.abs((lazy.pixels.data[i] ?? 0) - (whole.data[i] ?? 0))).toBeLessThanOrEqual(1);
    }
    // The far corner is in a tile the stroke never reached.
    expect(lazy.pixels.data[(399 * 600 + 599) * 4 + 3]).toBe(0);
  });
});
