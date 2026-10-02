import { describe, expect, it } from 'vitest';

import { setValue, toggleAnimation } from './keyframes';
import { allEffects, effectDef, newEffect, valuesAt, VIDEO_EFFECTS } from './registry';

const context = { width: 1920, height: 1080, sequenceWidth: 1920, sequenceHeight: 1080 };

describe('effect registry', () => {
  it('knows every effect once, with distinct setting keys', () => {
    const types = allEffects().map((d) => d.type);
    expect(new Set(types).size).toBe(types.length);
    for (const def of allEffects()) {
      const keys = def.params.map((p) => p.key);
      expect(new Set(keys).size, def.type).toBe(keys.length);
    }
  });

  it('gives every video effect a renderer and defaults of the right kind', () => {
    for (const def of VIDEO_EFFECTS) {
      expect(def.render, def.type).toBeTypeOf('function');
      const effect = newEffect(def.type, context);
      for (const p of def.params) {
        const value = effect?.params[p.key]?.value;
        const expected = {
          number: 'number',
          angle: 'number',
          boolean: 'boolean',
          choice: 'string',
          text: 'string',
          point: 'object',
          color: 'object',
          curve: 'object',
        }[p.kind];
        expect(typeof value, `${def.type}.${p.key}`).toBe(expected);
        if (p.kind === 'choice') expect(p.options?.some((o) => o.value === value)).toBe(true);
      }
    }
  });

  it('makes intrinsic effects that match what new clips get', () => {
    const motion = newEffect('motion', context);
    expect(motion?.intrinsic).toBe(true);
    expect(motion?.params.position?.value).toEqual([960, 540]);
    expect(effectDef('opacity')?.params.map((p) => p.key)).toEqual(['opacity', 'blendMode']);
  });

  it('reads values at a time, filling in missing settings', () => {
    const blur = newEffect('gaussian-blur', context);
    if (!blur) throw new Error('no blur');
    const blurriness = blur.params.blurriness;
    if (!blurriness) throw new Error('no blurriness');
    blur.params.blurriness = setValue(toggleAnimation(blurriness, 0), 20, 2);
    delete blur.params.repeatEdges;
    expect(valuesAt(blur, 1, context)).toMatchObject({ blurriness: 10, repeatEdges: false });
  });

  it('knows nothing of unknown types', () => {
    expect(newEffect('no-such-effect', context)).toBeNull();
  });
});
