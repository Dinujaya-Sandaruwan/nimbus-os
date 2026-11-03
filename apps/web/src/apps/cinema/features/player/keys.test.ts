import { describe, expect, it } from 'vitest';

import { actionForKey, stepLoop, stepSeekRun, stepSpeed } from './keys';

describe('actionForKey', () => {
  it('maps the usual player keys', () => {
    expect(actionForKey({ key: ' ' })).toEqual({ kind: 'toggle' });
    expect(actionForKey({ key: 'F' })).toEqual({ kind: 'fullscreen' });
    expect(actionForKey({ key: 'ArrowLeft' })).toEqual({ kind: 'seek', by: -5 });
    expect(actionForKey({ key: 'ArrowRight', shiftKey: true })).toEqual({ kind: 'seek', by: 30 });
    expect(actionForKey({ key: '4' })).toEqual({ kind: 'percent', to: 40 });
    expect(actionForKey({ key: 'N', shiftKey: true })).toEqual({ kind: 'previous' });
    expect(actionForKey({ key: 'g' })).toEqual({ kind: 'subtitleDelay', by: -0.25 });
  });

  it('leaves chords and other keys to the desktop', () => {
    expect(actionForKey({ key: 'f', ctrlKey: true })).toBeNull();
    expect(actionForKey({ key: 'n', altKey: true })).toBeNull();
    expect(actionForKey({ key: 's', metaKey: true })).toBeNull();
    expect(actionForKey({ key: 'Escape' })).toBeNull();
  });
});

describe('stepSeekRun', () => {
  it('adds up presses the same way close together', () => {
    const first = stepSeekRun({ total: 0, at: 0 }, 10, 5000);
    expect(first.total).toBe(10);
    expect(stepSeekRun(first, 10, 5500).total).toBe(20);
  });

  it('starts over when the direction changes or time passes', () => {
    const first = stepSeekRun({ total: 0, at: 0 }, 10, 5000);
    expect(stepSeekRun(first, -10, 5500).total).toBe(-10);
    expect(stepSeekRun(first, 10, 9000).total).toBe(10);
  });
});

describe('stepSpeed', () => {
  it('moves along the list and stops at its ends', () => {
    expect(stepSpeed(1, 1)).toBe(1.25);
    expect(stepSpeed(1, -1)).toBe(0.75);
    expect(stepSpeed(2, 1)).toBe(2);
    expect(stepSpeed(0.5, -1)).toBe(0.5);
  });
});

describe('stepLoop', () => {
  it('goes from start to end to clear', () => {
    const start = stepLoop({ a: null, b: null }, 10);
    expect(start).toEqual({ a: 10, b: null });
    const both = stepLoop(start, 20);
    expect(both).toEqual({ a: 10, b: 20 });
    expect(stepLoop(both, 30)).toEqual({ a: null, b: null });
  });

  it('takes an end before the start as a new start', () => {
    expect(stepLoop({ a: 10, b: null }, 5)).toEqual({ a: 5, b: null });
  });
});
