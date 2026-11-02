/** Adding, changing and ordering a slide's entrance animations. */
import { newId } from '../../shared/model/ids';
import type { Animation, AnimationEffect, Slide } from '../../shared/model/types';

/** Puts an effect on the elements: they keep their place in the order if they had one. */
export function setEffect(
  slide: Slide,
  ids: readonly string[],
  effect: AnimationEffect | null,
): Slide {
  const chosen = new Set(ids);
  const list = slide.animations ?? [];
  if (effect === null) {
    const { animations: _gone, ...rest } = slide;
    const left = list.filter((each) => !chosen.has(each.target));
    return left.length ? { ...rest, animations: left } : rest;
  }
  const changed = list.map((each) => {
    if (!chosen.has(each.target)) return each;
    const { dir: _dir, ...rest } = each;
    return { ...rest, effect };
  });
  const had = new Set(list.map((each) => each.target));
  const added: Animation[] = ids
    .filter((id) => !had.has(id))
    .map((target, index) => ({
      id: newId('a'),
      target,
      effect,
      // Selected together, they come in together.
      trigger: index === 0 ? 'click' : 'with',
      duration: effect === 'appear' ? 0 : 0.5,
      delay: 0,
    }));
  return { ...slide, animations: [...changed, ...added] };
}

export function patchAnimations(
  slide: Slide,
  ids: readonly string[],
  patch: Partial<Pick<Animation, 'dir' | 'trigger' | 'duration' | 'delay'>>,
): Slide {
  const chosen = new Set(ids);
  return {
    ...slide,
    animations: (slide.animations ?? []).map((each) =>
      chosen.has(each.id) ? { ...each, ...patch } : each,
    ),
  };
}

/** Moves one animation a place earlier or later. */
export function moveAnimation(slide: Slide, id: string, by: -1 | 1): Slide {
  const list = [...(slide.animations ?? [])];
  const at = list.findIndex((each) => each.id === id);
  const to = at + by;
  const moving = list[at];
  const other = list[to];
  if (!moving || !other) return slide;
  list[at] = other;
  list[to] = moving;
  return { ...slide, animations: list };
}

export function removeAnimation(slide: Slide, id: string): Slide {
  const left = (slide.animations ?? []).filter((each) => each.id !== id);
  const { animations: _gone, ...rest } = slide;
  return left.length ? { ...rest, animations: left } : rest;
}
