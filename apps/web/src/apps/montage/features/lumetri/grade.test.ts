import { describe, expect, it } from 'vitest';

import { fixture } from '../../shared/edit/testing';
import { findClip } from '../../shared/model/lookup';
import { lumetriOf, wheelColor, wheelPoint, withLumetri } from './grade';

describe('Lumetri Color panel', () => {
  it('adds a Lumetri Color to a clip once, and finds it after', () => {
    const { project, clip, build } = fixture();
    const sequence = build([[clip('v', 0, 30)]], [[clip('a', 0, 30, { kind: 'audio' })]]);
    const clipId = 'v#1';
    const first = withLumetri(project, sequence, clipId);
    expect(first).not.toBeNull();
    if (!first) return;
    const graded = findClip(first.sequence, clipId)?.clip;
    expect(graded && lumetriOf(graded)?.id).toBe(first.effectId);
    const again = withLumetri(project, first.sequence, clipId);
    expect(again).toEqual({ sequence: first.sequence, effectId: first.effectId });
    expect(withLumetri(project, sequence, 'a#2')).toBeNull();
    expect(withLumetri(project, sequence, 'missing')).toBeNull();
  });

  it('turns wheel points into tints and back', () => {
    expect(wheelColor({ angle: 0, radius: 0 })).toEqual([1, 1, 1]);
    expect(wheelColor({ angle: 0, radius: 1 })).toEqual([1, 0, 0]);
    expect(wheelColor({ angle: 1 / 3, radius: 1 })).toEqual([0, 1, 0]);
    const blue = wheelColor({ angle: 2 / 3, radius: 0.5 });
    [0.5, 0.5, 1].forEach((v, i) => {
      expect(blue[i]).toBeCloseTo(v);
    });
    for (const point of [
      { angle: 0.1, radius: 0.3 },
      { angle: 0.55, radius: 0.8 },
      { angle: 0.9, radius: 1 },
    ]) {
      const back = wheelPoint(wheelColor(point));
      expect(back.angle).toBeCloseTo(point.angle);
      expect(back.radius).toBeCloseTo(point.radius);
    }
    expect(wheelPoint([1, 1, 1])).toEqual({ angle: 0, radius: 0 });
  });
});
