/**
 * Every effect Montage knows, by type, and making new ones with their
 * default settings.
 */
import { createEffect } from '../model/create';
import type { Effect, ParamValue } from '../model/types';
import { paramAt } from '../render/params';
import { AUDIO_EFFECTS } from './audio';
import { INTRINSIC_EFFECTS } from './intrinsic';
import type { DefaultContext, EffectDef, ParamDef, Values } from './types';
import { BLUR_EFFECTS } from './video/blur';
import { COLOR_EFFECTS } from './video/color';
import { DISTORT_EFFECTS } from './video/distort';
import { GRAPHIC_EFFECTS } from './video/graphics';
import { GENERATE_EFFECTS } from './video/generate';
import { KEYING_EFFECTS } from './video/keying';
import { LUMETRI_EFFECTS } from './video/lumetri';
import { STYLIZE_EFFECTS } from './video/stylize';
import { TEXT_EFFECTS } from './video/text';
import { TRANSFORM_EFFECTS } from './video/transform';

/** The effects a clip can be given, as the Effects panel lists them. */
export const VIDEO_EFFECTS: readonly EffectDef[] = [
  ...COLOR_EFFECTS,
  ...LUMETRI_EFFECTS,
  ...BLUR_EFFECTS,
  ...STYLIZE_EFFECTS,
  ...TRANSFORM_EFFECTS,
  ...DISTORT_EFFECTS,
  ...KEYING_EFFECTS,
  ...GENERATE_EFFECTS,
  ...TEXT_EFFECTS,
];

const byType = new Map<string, EffectDef>();

/** Adds definitions to the registry. */
export function registerEffects(defs: readonly EffectDef[]): void {
  for (const def of defs) byType.set(def.type, def);
}

registerEffects(INTRINSIC_EFFECTS);
registerEffects(VIDEO_EFFECTS);
registerEffects(AUDIO_EFFECTS);
// Graphic layers aren't in the Effects panel; the Type and shape tools add them.
registerEffects(GRAPHIC_EFFECTS);

export function effectDef(type: string): EffectDef | undefined {
  return byType.get(type);
}

export function allEffects(): EffectDef[] {
  return [...byType.values()];
}

export function paramDefault(def: ParamDef, context: DefaultContext): ParamValue {
  return typeof def.default === 'function' ? def.default(context) : def.default;
}

/** A new effect of a type with its default settings, or null for an unknown type. */
export function newEffect(type: string, context: DefaultContext): Effect | null {
  const def = byType.get(type);
  if (!def) return null;
  const params = Object.fromEntries(def.params.map((p) => [p.key, paramDefault(p, context)]));
  return createEffect(type, params, def.intrinsic ?? false);
}

/** Every setting's value at `time`; ones the effect lacks take their defaults. */
export function valuesAt(effect: Effect, time: number, context: DefaultContext): Values {
  const def = byType.get(effect.type);
  const values: Values = {};
  for (const p of def?.params ?? []) {
    const stored = effect.params[p.key];
    values[p.key] = stored ? paramAt(stored, time) : paramDefault(p, context);
  }
  return values;
}
