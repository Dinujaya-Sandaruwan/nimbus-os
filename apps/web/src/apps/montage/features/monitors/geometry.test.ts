import { describe, expect, it } from 'vitest';

import { frameBox, renderScale, zoomLabel } from './geometry';

describe('frameBox', () => {
  const hd = { width: 1920, height: 1080 };

  it('fits the picture inside the viewport, keeping its shape', () => {
    expect(frameBox({ width: 976, height: 1000 }, hd, 'fit', 1)).toEqual({
      width: 960,
      height: 540,
    });
    expect(frameBox({ width: 2000, height: 286 }, hd, 'fit', 1)).toEqual({
      width: 480,
      height: 270,
    });
  });

  it('shows device pixels at a magnification', () => {
    expect(frameBox({ width: 10, height: 10 }, hd, 1, 2)).toEqual({ width: 960, height: 540 });
    expect(frameBox({ width: 10, height: 10 }, hd, 0.5, 1)).toEqual({ width: 960, height: 540 });
  });
});

describe('renderScale', () => {
  it('renders no finer than the screen shows', () => {
    expect(renderScale(1, 900, 1920)).toBe(0.5);
    expect(renderScale(1, 1000, 1920)).toBe(1);
    expect(renderScale(1, 200, 1920)).toBe(0.125);
  });

  it('keeps to the chosen resolution', () => {
    expect(renderScale(0.25, 1920, 1920)).toBe(0.25);
  });
});

it('names magnifications', () => {
  expect(zoomLabel('fit')).toBe('Fit');
  expect(zoomLabel(0.25)).toBe('25%');
});
