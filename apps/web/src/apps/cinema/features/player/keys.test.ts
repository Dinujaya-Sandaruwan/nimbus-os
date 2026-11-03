import { describe, expect, it } from 'vitest';

import { actionForKey, KEY_HINTS, stepLoop, stepSeekRun, stepSpeed, wheelVolumeStep } from './keys';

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

describe('wheelVolumeStep', () => {
  it('turns a notch of the wheel down into 5% less', () => {
    expect(wheelVolumeStep(100, 0)).toBeCloseTo(-0.05);
  });

  it('turns it up the other way', () => {
    expect(wheelVolumeStep(-100, 0)).toBeCloseTo(0.05);
  });

  it('counts a wheel that reports lines as well as one that reports pixels', () => {
    expect(wheelVolumeStep(3, 1)).toBeCloseTo(-0.05, 2);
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

  it('goes to the nearest on the list from a speed set on the slider', () => {
    expect(stepSpeed(1.1, 1)).toBe(1.25);
    expect(stepSpeed(1.1, -1)).toBe(1);
    expect(stepSpeed(3, -1)).toBe(2);
    expect(stepSpeed(3, 1)).toBe(3);
    expect(stepSpeed(0.25, 1)).toBe(0.5);
    expect(stepSpeed(0.25, -1)).toBe(0.25);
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

describe('KEY_HINTS', () => {
  /** A hint as the key press it describes. */
  const press = (hint: string) => {
    const shifted = hint.startsWith('Shift ');
    const name = shifted ? hint.slice('Shift '.length) : hint;
    return { key: name === 'Space' ? ' ' : name, shiftKey: shifted };
  };

  it('names the key that does what the button does', () => {
    expect(actionForKey(press(KEY_HINTS.toggle))).toEqual({ kind: 'toggle' });
    expect(actionForKey(press(KEY_HINTS.previous))).toEqual({ kind: 'previous' });
    expect(actionForKey(press(KEY_HINTS.next))).toEqual({ kind: 'next' });
    expect(actionForKey(press(KEY_HINTS.back))).toEqual({ kind: 'seek', by: -10 });
    expect(actionForKey(press(KEY_HINTS.forward))).toEqual({ kind: 'seek', by: 10 });
    expect(actionForKey(press(KEY_HINTS.mute))).toEqual({ kind: 'mute' });
    expect(actionForKey(press(KEY_HINTS.subtitles))).toEqual({ kind: 'subtitles' });
    expect(actionForKey(press(KEY_HINTS.pip))).toEqual({ kind: 'pip' });
    expect(actionForKey(press(KEY_HINTS.fullscreen))).toEqual({ kind: 'fullscreen' });
  });
});
