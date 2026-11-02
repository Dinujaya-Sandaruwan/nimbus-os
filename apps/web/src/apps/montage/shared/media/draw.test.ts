import { describe, expect, it } from 'vitest';

import { drawWaveform } from './draw';
import type { Peaks } from './waveform';

/** A canvas that records the height of the bars drawn on it. */
function recordingCanvas() {
  const heights: number[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 100;
  canvas.getContext = (() => ({
    clearRect: () => undefined,
    fillRect: (_x: number, _y: number, _w: number, h: number) => {
      heights.push(h);
    },
    fillStyle: '',
  })) as unknown as HTMLCanvasElement['getContext'];
  return { canvas, heights };
}

const peaks = { rate: 4, channels: [new Float32Array([0.5, 0.5, 0.5, 0.5])] } as unknown as Peaks;

describe('drawWaveform', () => {
  it('draws at the level it is given', () => {
    const full = recordingCanvas();
    drawWaveform(full.canvas, peaks);
    expect(full.heights[0]).toBeCloseTo(45);
    const half = recordingCanvas();
    drawWaveform(half.canvas, peaks, 0, 1, 0.5);
    expect(half.heights[0]).toBeCloseTo(22.5);
  });

  it('stops a loud clip at the top of its lane', () => {
    const loud = recordingCanvas();
    drawWaveform(loud.canvas, peaks, 0, 1, 8);
    expect(loud.heights[0]).toBeCloseTo(90);
  });
});
