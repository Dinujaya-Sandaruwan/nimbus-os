import { describe, expect, it } from 'vitest';

import { fitView, formatZoom, stepZoom, toImage, toScreen, zoomAt } from './view';

describe('the view', () => {
  it('fits large images and keeps small ones at 100%', () => {
    const big = fitView({ width: 2000, height: 1000 }, { width: 1048, height: 800 });
    expect(big.zoom).toBe(0.5);
    expect(big.x).toBe(24);
    expect(fitView({ width: 100, height: 100 }, { width: 1000, height: 800 }).zoom).toBe(1);
    expect(fitView({ width: 100, height: 100 }, { width: 448, height: 800 }, true).zoom).toBe(4);
  });

  it('zooms about a point', () => {
    const view = { zoom: 1, x: 0, y: 0 };
    const zoomed = zoomAt(view, 2, { x: 100, y: 50 });
    expect(toImage(zoomed, { x: 100, y: 50 })).toEqual({ x: 100, y: 50 });
    expect(toScreen(zoomed, { x: 10, y: 10 })).toEqual({ x: -80, y: -30 });
  });

  it('steps through zoom levels', () => {
    expect(stepZoom(1, 1)).toBe(2);
    expect(stepZoom(1, -1)).toBeCloseTo(2 / 3);
    expect(stepZoom(0.7, -1)).toBeCloseTo(2 / 3);
    expect(stepZoom(64, 1)).toBe(64);
  });

  it('formats zoom', () => {
    expect(formatZoom(1)).toBe('100%');
    expect(formatZoom(1 / 3)).toBe('33%');
    expect(formatZoom(1 / 64)).toBe('1.6%');
  });
});
