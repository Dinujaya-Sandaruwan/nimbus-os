import { afterEach, describe, expect, it } from 'vitest';
import { fixedBox, menuRoom, placeMenu } from './placeMenu';

const size = { width: 280, height: 400 };
const window1 = { left: 255, top: 34, width: 1200, height: 750 };

afterEach(() => {
  document.body.replaceChildren();
});

describe('placeMenu', () => {
  it('opens at the point, measured from the window it sits in', () => {
    const place = placeMenu({ x: 338, y: 200 }, size, window1, 240);
    expect(place).toEqual({ left: 83, top: 166, flip: false });
  });

  it('moves up and in rather than leave the window', () => {
    const place = placeMenu({ x: 1400, y: 700 }, size, window1, 240);
    expect(place.top).toBe(344);
    expect(place.left).toBe(914);
    expect(place.flip).toBe(true);
  });

  it('gives a menu the window less its margins', () => {
    expect(menuRoom(window1)).toBe(738);
  });
});

describe('fixedBox', () => {
  it('is the transformed ancestor when there is one', () => {
    const frame = document.createElement('div');
    frame.style.willChange = 'transform';
    frame.getBoundingClientRect = () => ({ ...window1 }) as DOMRect;
    const menu = document.createElement('div');
    frame.append(menu);
    document.body.append(frame);
    expect(fixedBox(menu)).toMatchObject(window1);
  });

  it('is the screen otherwise', () => {
    const menu = document.createElement('div');
    document.body.append(menu);
    expect(fixedBox(menu)).toEqual({
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    });
  });
});
