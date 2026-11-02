import { describe, expect, it } from 'vitest';

import type { SlideElement } from '../../shared/model/types';

import { hitElement, lineEnds } from './hit';

const shape = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  extra: object = {},
): SlideElement => ({
  id,
  name: id,
  kind: 'shape',
  x,
  y,
  w,
  h,
  geom: { prst: 'rect' },
  ...extra,
});

describe('hit testing', () => {
  it('finds the topmost element', () => {
    const list = [shape('a', 0, 0, 100, 100), shape('b', 50, 50, 100, 100)];
    expect(hitElement(list, { x: 60, y: 60 }, 3)?.id).toBe('b');
    expect(hitElement(list, { x: 10, y: 10 }, 3)?.id).toBe('a');
    expect(hitElement(list, { x: 400, y: 400 }, 3)).toBeUndefined();
  });

  it('honours a turn', () => {
    const list = [shape('a', 100, 145, 100, 10, { rot: 90 })];
    expect(hitElement(list, { x: 150, y: 110 }, 0)?.id).toBe('a');
    expect(hitElement(list, { x: 110, y: 150 }, 0)).toBeUndefined();
  });

  it('only catches a line near the line itself', () => {
    const line = shape('l', 0, 0, 100, 100, { geom: { prst: 'line' } });
    expect(hitElement([line], { x: 50, y: 52 }, 4)?.id).toBe('l');
    expect(hitElement([line], { x: 90, y: 10 }, 4)).toBeUndefined();
  });

  it("finds a flipped line's ends", () => {
    const [a, b] = lineEnds({ x: 0, y: 0, w: 10, h: 20, flipH: true });
    expect(a).toEqual({ x: 10, y: 0 });
    expect(b).toEqual({ x: 0, y: 20 });
  });

  it('sees through the gaps in a group', () => {
    const group: SlideElement = {
      id: 'g',
      name: 'g',
      kind: 'group',
      x: 0,
      y: 0,
      w: 100,
      h: 100,
      children: [shape('a', 0, 0, 10, 10), shape('b', 90, 90, 10, 10)],
    };
    expect(hitElement([group], { x: 5, y: 5 }, 0)?.id).toBe('g');
    expect(hitElement([group], { x: 50, y: 50 }, 0)).toBeUndefined();
  });
});
