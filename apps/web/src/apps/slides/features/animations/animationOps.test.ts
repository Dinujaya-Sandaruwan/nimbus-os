import { describe, expect, it } from 'vitest';

import type { Slide } from '../../shared/model/types';

import { moveAnimation, patchAnimations, removeAnimation, setEffect } from './animationOps';

const blank: Slide = { id: 's', layoutId: 'l', elements: [] };

describe('animation ops', () => {
  it('brings elements selected together in on one click', () => {
    const slide = setEffect(blank, ['a', 'b'], 'fade');
    expect(slide.animations?.map((each) => each.trigger)).toEqual(['click', 'with']);
    expect(slide.animations?.map((each) => each.effect)).toEqual(['fade', 'fade']);
  });

  it('changes an effect in place, forgetting a direction it may not have', () => {
    const one = setEffect(setEffect(blank, ['a'], 'flyIn'), ['b'], 'fade');
    const id = one.animations?.[0]?.id ?? '';
    const turned = patchAnimations(one, [id], { dir: 'l' });
    const changed = setEffect(turned, ['a'], 'zoom');
    expect(changed.animations?.map((each) => each.target)).toEqual(['a', 'b']);
    expect(changed.animations?.[0]?.effect).toBe('zoom');
    expect(changed.animations?.[0]?.dir).toBeUndefined();
  });

  it('takes animations off and leaves no empty list behind', () => {
    const slide = setEffect(setEffect(blank, ['a'], 'fade'), ['a'], null);
    expect(slide.animations).toBeUndefined();
    const one = setEffect(blank, ['a'], 'fade');
    expect(removeAnimation(one, one.animations?.[0]?.id ?? '').animations).toBeUndefined();
  });

  it('reorders within bounds only', () => {
    const slide = setEffect(setEffect(blank, ['a'], 'fade'), ['b'], 'fade');
    const first = slide.animations?.[0]?.id ?? '';
    expect(moveAnimation(slide, first, -1)).toBe(slide);
    expect(moveAnimation(slide, first, 1).animations?.map((each) => each.target)).toEqual([
      'b',
      'a',
    ]);
  });
});
