/**
 * Runs a clip's effects on a picture, top to bottom as the Effect Controls
 * panel lists them. Each effect's masks limit where it changes the
 * picture. Targets an effect makes along the way are released after it.
 */
import { effectDef, valuesAt } from '../effects/registry';
import type { DefaultContext, FxContext } from '../effects/types';
import type { Clip, Effect, Project, Sequence } from '../model/types';
import type { Compositor, Target } from './compositor';
import { maskTexture, mixByMask } from './masks';

export interface EffectFrame {
  project: Project;
  sequence: Sequence;
  clip: Clip;
  /** The sequence frame and the clip's source seconds it shows. */
  frame: number;
  time: number;
  /** The clip's picture size, which effect points and defaults are measured in. */
  size: DefaultContext;
}

/** Whether any of `effects` renders at a stage. */
export function hasEffects(effects: readonly Effect[], stage: 'source' | 'layer'): boolean {
  return effects.some((e) => {
    const def = effectDef(e.type);
    return def?.render !== undefined && (def.stage ?? 'source') === stage;
  });
}

/**
 * The picture after the effects of one stage. `scale` is target pixels per
 * clip pixel. The input is left alone; the result is either it (nothing
 * changed) or a new target the caller releases.
 */
export function applyEffects(
  compositor: Compositor,
  input: Target,
  effects: readonly Effect[],
  stage: 'source' | 'layer',
  scale: number,
  frame: EffectFrame,
): Target {
  let current = input;
  for (const effect of effects) {
    const def = effectDef(effect.type);
    if (!def?.render || (def.stage ?? 'source') !== stage) continue;
    const made: Target[] = [];
    const fx: FxContext = {
      compositor,
      width: current.width,
      height: current.height,
      scale,
      time: frame.time,
      frame: frame.frame,
      project: frame.project,
      clip: frame.clip,
      sequence: frame.sequence,
      run: (fragment, inputs, uniforms, size) => {
        const out = compositor.target(size?.width ?? current.width, size?.height ?? current.height);
        made.push(out);
        compositor.pass(fragment, inputs, uniforms, out);
        return out;
      },
      upload: (image) => compositor.upload({ image, width: image.width, height: image.height }),
      table: (data, width, height) => compositor.table(data, width, height),
    };
    let result = def.render(fx, current, valuesAt(effect, frame.time, frame.size));
    if (effect.masks.length && result !== current) {
      const mask = maskTexture(
        compositor,
        effect.masks,
        frame.time,
        current.width,
        current.height,
        scale,
      );
      result = mixByMask(compositor, current, result, mask);
      made.push(result);
    }
    for (const target of made) if (target !== result) compositor.release(target);
    if (current !== input && current !== result) compositor.release(current);
    current = result;
  }
  return current;
}
