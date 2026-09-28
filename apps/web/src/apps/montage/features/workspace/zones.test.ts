import { describe, expect, it } from 'vitest';

import { zoneAt, zoneBox } from './zones';

const box = { left: 100, top: 100, width: 400, height: 300 };

describe('dock zones', () => {
  it('adds a tab over the tab strip or the middle', () => {
    expect(zoneAt(box, 110, 110)).toBe('center');
    expect(zoneAt(box, 300, 250)).toBe('center');
  });

  it('docks beside the nearest edge', () => {
    expect(zoneAt(box, 120, 250)).toBe('left');
    expect(zoneAt(box, 480, 250)).toBe('right');
    expect(zoneAt(box, 300, 140)).toBe('top');
    expect(zoneAt(box, 300, 390)).toBe('bottom');
  });

  it('highlights half the frame for an edge', () => {
    expect(zoneBox(box, 'right')).toEqual({ left: 300, top: 100, width: 200, height: 300 });
    expect(zoneBox(box, 'bottom')).toEqual({ left: 100, top: 250, width: 400, height: 150 });
  });
});
