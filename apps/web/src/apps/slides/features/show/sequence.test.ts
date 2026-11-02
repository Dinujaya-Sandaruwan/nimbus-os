import { describe, expect, it } from 'vitest';

import type { Animation, Slide } from '../../shared/model/types';

import { entrance, transitionMoves } from './keyframes';
import { lengthOf, playOrder, sequenceOf, stepOfTargets } from './sequence';

const anim = (
  target: string,
  trigger: Animation['trigger'],
  extra: Partial<Animation> = {},
): Animation => ({
  id: target,
  target,
  effect: 'fade',
  trigger,
  duration: 0.5,
  delay: 0,
  ...extra,
});

describe('sequenceOf', () => {
  it('starts a new step on each click', () => {
    const { auto, steps } = sequenceOf([anim('a', 'click'), anim('b', 'click')]);
    expect(auto).toEqual([]);
    expect(steps.map((plays) => plays.map((play) => play.target))).toEqual([['a'], ['b']]);
  });

  it('plays a "with" alongside the one before it and an "after" once that ends', () => {
    const { steps } = sequenceOf([
      anim('a', 'click'),
      anim('b', 'with', { delay: 0.1 }),
      anim('c', 'after'),
    ]);
    const plays = steps[0] ?? [];
    expect(plays.map((play) => play.delay)).toEqual([0, 0.1, 0.6]);
    expect(lengthOf(plays)).toBeCloseTo(1.1);
  });

  it('plays what comes before any click on its own', () => {
    const { auto, steps } = sequenceOf([anim('a', 'after'), anim('b', 'with'), anim('c', 'click')]);
    expect(auto.map((play) => play.target)).toEqual(['a', 'b']);
    expect(steps).toHaveLength(1);
  });

  it('knows which click brings in each element', () => {
    const steps = stepOfTargets(sequenceOf([anim('a', 'with'), anim('b', 'click')]));
    expect(steps.has('a')).toBe(false);
    expect(steps.get('b')).toBe(1);
  });
});

describe('playOrder', () => {
  const slides = [{}, { hidden: true }, {}] as Slide[];
  it('skips hidden slides', () => {
    expect(playOrder({ slides }, 0)).toEqual([0, 2]);
  });
  it('keeps a hidden slide the show starts on', () => {
    expect(playOrder({ slides }, 1)).toEqual([0, 1, 2]);
  });
});

describe('moves', () => {
  it('pushes both slides the way it travels', () => {
    const moves = transitionMoves('push', 'l');
    expect(moves.incoming?.[0]?.transform).toBe('translateX(100%)');
    expect(moves.outgoing?.[1]?.transform).toBe('translateX(-100%)');
  });

  it('cuts without moving anything', () => {
    expect(transitionMoves('cut')).toEqual({});
  });

  it('keeps an element turned while it flies in', () => {
    const { frames } = entrance(
      'flyIn',
      'r',
      { x: 100, y: 0, w: 50, h: 50, rot: 30 },
      { w: 960, h: 540 },
    );
    expect(frames[0]?.transform).toBe('translate(-150px, 0px) rotate(30deg)');
    expect(frames[1]?.transform).toBe('translate(0px, 0px) rotate(30deg)');
  });
});
