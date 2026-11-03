import { describe, expect, it } from 'vitest';

import { barsInFrame, barsSettled, readBars, type BarReading } from './bakedBars';

/** A frame with `bar` black rows at each end and rows of `level` between them. */
function frame(rows: number, bar: number, level: number, width = 2): number[] {
  const pixels: number[] = [];
  for (let row = 0; row < rows; row++) {
    const value = row < bar || row >= rows - bar ? 16 : level;
    for (let column = 0; column < width; column++) pixels.push(value, value, value, 255);
  }
  return pixels;
}

describe('barsInFrame', () => {
  it('finds the bars drawn into a frame', () => {
    expect(barsInFrame(frame(100, 12, 200), 2, 100)).toBeCloseTo(0.12);
  });

  it('calls a frame with picture to its edges bar-free', () => {
    expect(barsInFrame(frame(100, 0, 200), 2, 100)).toBe(0);
    expect(barsInFrame(frame(100, 1, 200), 2, 100)).toBe(0);
  });

  it('takes the thinner bar when a dark scene darkens one side', () => {
    const pixels = frame(100, 12, 200);
    for (let at = 80 * 2 * 4; at < 88 * 2 * 4; at++) pixels[at] = 16;
    expect(barsInFrame(pixels, 2, 100)).toBeCloseTo(0.12);
    const uneven = frame(100, 12, 200);
    for (let at = 12 * 2 * 4; at < 15 * 2 * 4; at++) uneven[at] = 16;
    expect(barsInFrame(uneven, 2, 100)).toBeCloseTo(0.12);
  });

  it('says nothing about a black or very dark frame', () => {
    expect(barsInFrame(frame(100, 0, 16), 2, 100)).toBeNull();
    expect(barsInFrame(frame(100, 12, 40), 2, 100)).toBeNull();
  });

  it('distrusts bars wider than any film has', () => {
    expect(barsInFrame(frame(100, 30, 200), 2, 100)).toBeNull();
  });
});

describe('readBars', () => {
  const after = (shares: number[]) =>
    shares.reduce<BarReading | null>((reading, share) => readBars(reading, share), null);

  it('trusts bars once frames agree', () => {
    expect(after([0.12, 0.12])?.trusted).toBe(0);
    expect(after([0.12, 0.12, 0.12])?.trusted).toBe(0.12);
  });

  it('ignores a darker scene that makes the bars look wider', () => {
    expect(after([0.12, 0.18, 0.12, 0.19, 0.12])?.trusted).toBe(0.12);
  });

  it('keeps the bars it has until a thinner reading is agreed', () => {
    const steps = [0.15, 0.15, 0.15, 0.1];
    expect(after(steps)?.trusted).toBe(0.15);
    expect(after([...steps, 0.1, 0.1])?.trusted).toBe(0.1);
  });

  it('stops looking when a film plainly has no bars, or after enough frames', () => {
    expect(barsSettled(readBars(null, 0))).toBe(false);
    const none = after([0, 0, 0]);
    expect(none && barsSettled(none)).toBe(true);
    const barred = after(Array.from({ length: 40 }, () => 0.12));
    expect(barred && barsSettled(barred)).toBe(true);
    const early = after(Array.from({ length: 10 }, () => 0.12));
    expect(early && barsSettled(early)).toBe(false);
  });
});
