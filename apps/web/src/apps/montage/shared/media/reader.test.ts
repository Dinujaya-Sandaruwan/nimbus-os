import { describe, expect, it } from 'vitest';

import { FrameReader, type FrameSource, type TimedFrame } from './reader';

const RATE = 10;
const LENGTH = 50;

/** A 5-second file at 10 fps that counts how it's read. */
function file() {
  const counts = { seeks: 0, decoded: 0 };
  const frame = (i: number): TimedFrame => ({ timestamp: i / RATE, duration: 1 / RATE });
  const index = (time: number) => Math.min(LENGTH - 1, Math.floor(time * RATE + 1e-9));
  const source: FrameSource<TimedFrame> = {
    async *frames(start) {
      for (let i = index(start); i < LENGTH; i++) {
        await Promise.resolve();
        counts.decoded++;
        yield frame(i);
      }
    },
    frameAt(time) {
      counts.seeks++;
      counts.decoded++;
      return Promise.resolve(frame(index(time)));
    },
  };
  return { source, counts };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('FrameReader', () => {
  it('seeks for a jump and walks forward through nearby frames', async () => {
    const { source, counts } = file();
    const reader = new FrameReader(source, 0, 8, 0);
    expect((await reader.frameAt(2.05))?.timestamp).toBe(2);
    expect((await reader.frameAt(2.35))?.timestamp).toBeCloseTo(2.3);
    expect(counts.seeks).toBe(1);
    expect((await reader.frameAt(4.5))?.timestamp).toBe(4.5);
    expect(counts.seeks).toBe(2);
  });

  it('shows frames it has kept again without decoding them', async () => {
    const { source, counts } = file();
    const reader = new FrameReader(source, 0, 8, 0);
    for (const t of [1, 1.1, 1.2, 1.3]) await reader.frameAt(t);
    const decoded = counts.decoded;
    expect((await reader.frameAt(1.15))?.timestamp).toBeCloseTo(1.1);
    expect((await reader.frameAt(1))?.timestamp).toBe(1);
    expect(counts.decoded).toBe(decoded);
    expect(counts.seeks).toBe(1);
  });

  it('decodes ahead of the playhead while playing, up to its limit', async () => {
    const { source, counts } = file();
    const reader = new FrameReader(source, 0, 12, 4);
    await reader.frameAt(0);
    await reader.frameAt(0.1);
    await settle();
    // The seek, frame 0 again as reading in order starts, frame 0.1 and four past it.
    expect(counts.decoded).toBe(1 + 2 + 4);
    const decoded = counts.decoded;
    expect((await reader.frameAt(0.3))?.timestamp).toBeCloseTo(0.3);
    expect(counts.decoded - decoded).toBeLessThanOrEqual(2);
  });

  it('keeps no more than its capacity, dropping frames far from the playhead', async () => {
    const { source, counts } = file();
    const reader = new FrameReader(source, 0, 3, 0);
    for (const t of [0, 0.1, 0.2, 0.3, 0.4]) await reader.frameAt(t);
    const decoded = counts.decoded;
    await reader.frameAt(0.3);
    expect(counts.decoded).toBe(decoded);
    await reader.frameAt(0);
    expect(counts.seeks).toBe(2);
  });

  it('holds the last frame past the end of the file and the first before its start', async () => {
    const { source } = file();
    const reader = new FrameReader(source, 0.2, 8, 0);
    expect((await reader.frameAt(0))?.timestamp).toBeCloseTo(0.2);
    expect((await reader.frameAt(4.85))?.timestamp).toBeCloseTo(4.8);
    expect((await reader.frameAt(5.4))?.timestamp).toBeCloseTo(4.9);
  });
});
