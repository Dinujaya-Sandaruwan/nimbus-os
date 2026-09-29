import { describe, expect, it } from 'vitest';

import { setParam } from '../../shared/edit/effects';
import { putSequence } from '../../shared/edit/sequence';
import { fixture } from '../../shared/edit/testing';
import { createGenerated } from '../../shared/model/create';
import {
  handleAt,
  motionAt,
  motionBoxes,
  moved,
  rotation,
  scaled,
  turned,
  type MotionBox,
} from './motion';

function halfSize() {
  const { project, clip, build } = fixture();
  const top = clip('top', 0, 100);
  const bottom = clip('bottom', 0, 100);
  const motionId = top.effects.find((e) => e.type === 'motion')?.id ?? '';
  const seq = setParam(build([[bottom], [top]]), top.id, motionId, 'scale', 50, 0);
  return { project: putSequence(project, seq), sequence: seq };
}

describe('motion boxes', () => {
  it('boxes each picture as Motion places it, topmost first', () => {
    const { project, sequence } = halfSize();
    const [top, bottom] = motionBoxes(project, sequence, 10);
    expect(top?.clip.name).toBe('top');
    expect(top?.corners).toEqual([
      [480, 270],
      [1440, 270],
      [1440, 810],
      [480, 810],
    ]);
    expect(top).toMatchObject({ position: [960, 540], scale: 50, rotation: 0, uniform: true });
    expect(bottom?.corners[2]).toEqual([1920, 1080]);
    expect(motionBoxes(project, sequence, 200)).toEqual([]);
  });

  it('finds the topmost picture under a point', () => {
    const { project, sequence } = halfSize();
    const boxes = motionBoxes(project, sequence, 0);
    expect(motionAt(boxes, [960, 540])?.clip.name).toBe('top');
    expect(motionAt(boxes, [100, 100])?.clip.name).toBe('bottom');
    expect(motionAt(boxes, [3000, 100])).toBeNull();
  });

  it('leaves out graphics and adjustment layers', () => {
    const { project, clip, build } = fixture();
    const adjustment = createGenerated('adjustment-layer', 'Adjustment Layer', {
      width: 1920,
      height: 1080,
      rate: { num: 30, den: 1 },
      duration: 5,
      color: '#000000',
    });
    const withItem = { ...project, items: { ...project.items, [adjustment.id]: adjustment } };
    const seq = build([[clip('a', 0, 100)], [clip('adj', 0, 100, { sourceId: adjustment.id })]]);
    expect(motionBoxes(withItem, seq, 0).map((b) => b.clip.name)).toEqual(['a']);
  });
});

describe('dragging a box', () => {
  const box: MotionBox = {
    clip: {} as MotionBox['clip'],
    motion: {} as MotionBox['motion'],
    corners: [
      [480, 270],
      [1440, 270],
      [1440, 810],
      [480, 810],
    ],
    position: [960, 540],
    scale: 50,
    scaleWidth: 80,
    uniform: true,
    rotation: 10,
  };

  it('scales by a corner, moves inside and turns just outside a corner', () => {
    expect(handleAt(box, [484, 272], 10)).toEqual({ kind: 'scale', corner: 0 });
    expect(handleAt(box, [900, 500], 10)).toEqual({ kind: 'move' });
    expect(handleAt(box, [1460, 830], 10)).toEqual({ kind: 'rotate', corner: 2 });
    expect(handleAt(box, [1700, 540], 10)).toBeNull();
  });

  it('moves, keeping to one axis on request', () => {
    expect(moved(box, [900, 500], [950, 480], false)).toEqual([1010, 520]);
    expect(moved(box, [900, 500], [950, 480], true)).toEqual([1010, 540]);
  });

  it('scales by how far the corner is from the position', () => {
    expect(scaled(box, [480, 270], [0, 0])).toEqual({ scale: 100 });
    expect(scaled({ ...box, uniform: false }, [480, 270], [720, 405])).toEqual({
      scale: 25,
      scaleWidth: 40,
    });
  });

  it('turns clockwise round the position, snapping to 15° on request', () => {
    expect(turned([0, 0], [10, 0], [0, 10])).toBeCloseTo(90);
    expect(turned([0, 0], [-10, 1], [-10, -1])).toBeCloseTo(11.42, 1);
    expect(rotation(box, 90, false)).toBe(100);
    expect(rotation(box, 38, true)).toBe(45);
  });
});
