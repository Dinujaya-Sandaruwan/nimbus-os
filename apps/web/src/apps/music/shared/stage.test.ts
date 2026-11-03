import { describe, expect, it } from 'vitest';

import { activeSlot, offsetWithin, registerSlot } from './stage';

const box = () => document.createElement('div');

describe('slots for the player', () => {
  it('prefers the most important slot, then the newest', () => {
    const rail = box();
    const nowPlaying = box();
    const strip = box();
    const offRail = registerSlot(rail, 1);
    expect(activeSlot()).toBe(rail);
    const offNowPlaying = registerSlot(nowPlaying, 2);
    const offStrip = registerSlot(strip, 1);
    expect(activeSlot()).toBe(nowPlaying);
    offNowPlaying();
    expect(activeSlot()).toBe(strip);
    offStrip();
    expect(activeSlot()).toBe(rail);
    offRail();
    expect(activeSlot()).toBeNull();
  });
});

describe('offsetWithin', () => {
  it('adds up offsets through the positioned ancestors', () => {
    const root = box();
    const middle = box();
    const leaf = box();
    const set = (element: HTMLElement, values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        Object.defineProperty(element, key, { value, configurable: true });
      }
    };
    set(leaf, {
      offsetLeft: 5,
      offsetTop: 7,
      offsetWidth: 300,
      offsetHeight: 200,
      offsetParent: middle,
    });
    set(middle, { offsetLeft: 10, offsetTop: 20, offsetParent: root, clientLeft: 1, clientTop: 2 });
    set(root, { clientLeft: 0, clientTop: 0 });
    expect(offsetWithin(leaf, root)).toEqual({ x: 16, y: 29, width: 300, height: 200 });
  });
});
