/** How the number fields of Effect Controls and Essential Graphics show, scrub and clamp values. */
import type { ParamDef } from '../effects/types';

/** Decimal places a value shows, from its step (one place without a step). */
export function decimals(step: number | undefined): number {
  if (!step) return 1;
  return Math.max(0, Math.min(4, Math.ceil(-Math.log10(step) - 1e-9)));
}

/** How much one pixel of scrubbing changes a value. */
export function scrubStep(def: Pick<ParamDef, 'min' | 'max' | 'step'>): number {
  const range = (def.max ?? 100) - (def.min ?? 0);
  const step = def.step ?? 0.1;
  return range >= 10 ? Math.max(step, 1) : Math.max(step, range / 100);
}

export function clampValue(def: Pick<ParamDef, 'hardMin' | 'hardMax'>, value: number): number {
  return Math.min(def.hardMax ?? Infinity, Math.max(def.hardMin ?? -Infinity, value));
}
