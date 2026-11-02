/** Transitions and entrance animations, read back from a slide part. */
import { newId } from '../../shared/model/ids';
import type {
  Animation,
  AnimationEffect,
  Direction,
  Transition,
  TransitionType,
} from '../../shared/model/types';

import type { Source } from './readContext';
import { attr, boolAttr, deep, kid, kids, NS, numAttr } from './xml';

const EFFECTS: Record<number, AnimationEffect> = {
  1: 'appear',
  2: 'flyIn',
  10: 'fade',
  16: 'split',
  22: 'wipe',
  23: 'zoom',
  53: 'zoom',
  26: 'bounce',
  42: 'floatIn',
  47: 'floatIn',
};

const SUBTYPE_DIR: Record<number, Direction> = { 1: 'u', 2: 'r', 4: 'd', 8: 'l' };

const NAMED: Record<string, TransitionType> = {
  fade: 'fade',
  dissolve: 'fade',
  push: 'push',
  wipe: 'wipe',
  split: 'split',
  cover: 'cover',
  pull: 'uncover',
  zoom: 'zoom',
  cut: 'cut',
};

const SPEEDS: Record<string, number> = { fast: 0.5, med: 0.75, slow: 1.25 };

function fromElement(el: Element, source: Source): Transition {
  const inner = kids(el)[0];
  const type = inner ? NAMED[inner.localName] : 'none';
  if (inner && !type)
    source.warnings.add('Some transitions aren’t supported here and play as fades.');
  const exact = Number(el.getAttributeNS(NS.p14, 'dur') ?? attr(el, 'p14:dur') ?? NaN);
  const dir = attr(inner, 'dir');
  const transition: Transition = {
    type: type ?? 'fade',
    duration: Number.isFinite(exact) ? exact / 1000 : (SPEEDS[attr(el, 'spd') ?? ''] ?? 0.75),
  };
  if (dir === 'l' || dir === 'r' || dir === 'u' || dir === 'd') transition.dir = dir;
  if (boolAttr(el, 'advClick') === false) transition.advanceClick = false;
  const after = numAttr(el, 'advTm');
  if (after !== undefined) transition.advanceAfter = after / 1000;
  return transition;
}

/** `<p:transition>` may sit directly on the slide or inside markup compatibility's wrapper. */
export function readTransition(root: Element, source: Source): Transition | undefined {
  const direct = kid(root, 'transition');
  if (direct) return fromElement(direct, source);
  for (const wrapper of kids(root, 'AlternateContent')) {
    const choice = kid(kid(wrapper, 'Choice'), 'transition');
    const fallback = kid(kid(wrapper, 'Fallback'), 'transition');
    const chosen =
      choice && kids(choice)[0] && NAMED[kids(choice)[0]?.localName ?? ''] ? choice : fallback;
    if (chosen) return fromElement(chosen, source);
    if (choice) return fromElement(choice, source);
  }
  return undefined;
}

export function readAnimations(
  root: Element,
  shapeIds: Map<string, string>,
  source: Source,
): Animation[] | undefined {
  const timing = kid(root, 'timing');
  if (!timing) return undefined;
  const out: Animation[] = [];
  const seen = new Set<string>();
  for (const node of deep(timing, 'cTn')) {
    if (!attr(node, 'presetClass')) continue;
    if (attr(node, 'presetClass') !== 'entr') {
      source.warnings.add('Only entrance animations are kept: exits and emphasis were dropped.');
      continue;
    }
    const spid = attr(deep(node, 'spTgt')[0], 'spid');
    const target = spid ? shapeIds.get(spid) : undefined;
    if (!target || seen.has(target + (attr(node, 'nodeType') ?? ''))) continue;
    // Paragraphs of a shape built one by one come in as one animation.
    seen.add(target + (attr(node, 'nodeType') ?? ''));
    const presetId = numAttr(node, 'presetID') ?? 10;
    const effect = EFFECTS[presetId];
    if (!effect)
      source.warnings.add('Some entrance animations aren’t supported here and play as fades.');
    const nodeType = attr(node, 'nodeType');
    const durations = deep(node, 'cTn')
      .map((inner) => numAttr(inner, 'dur') ?? 0)
      .filter((value) => value > 1);
    const delay = numAttr(kid(kid(node, 'stCondLst'), 'cond'), 'delay') ?? 0;
    const dir = SUBTYPE_DIR[numAttr(node, 'presetSubtype') ?? 0];
    const chosen = effect ?? 'fade';
    out.push({
      id: newId('a'),
      target,
      effect: chosen,
      ...(dir && (chosen === 'flyIn' || chosen === 'wipe') ? { dir } : {}),
      trigger: nodeType === 'afterEffect' ? 'after' : nodeType === 'withEffect' ? 'with' : 'click',
      duration: durations.length ? Math.max(...durations) / 1000 : 0.5,
      delay: delay / 1000,
    });
  }
  return out.length ? out : undefined;
}
