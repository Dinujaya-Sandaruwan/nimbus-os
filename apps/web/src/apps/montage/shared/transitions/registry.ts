/**
 * Every transition Montage knows, by type; making new ones with their
 * default settings; and which ones Ctrl+D and Ctrl+Shift+D apply.
 */
import { paramDefault } from '../effects/registry';
import type { DefaultContext, Values } from '../effects/types';
import { newId } from '../model/create';
import type { Transition } from '../model/types';
import { AUDIO_TRANSITIONS } from './audio';
import type { TransitionDef } from './types';
import { VIDEO_TRANSITIONS } from './video';

export const DEFAULT_TRANSITION = { video: 'cross-dissolve', audio: 'constant-power' } as const;

const byType = new Map<string, TransitionDef>(
  [...VIDEO_TRANSITIONS, ...AUDIO_TRANSITIONS].map((def) => [def.type, def]),
);

export function transitionDef(type: string): TransitionDef | undefined {
  return byType.get(type);
}

export function allTransitions(): TransitionDef[] {
  return [...byType.values()];
}

/** A new transition with its default settings, or null for an unknown type. */
export function newTransition(
  type: string,
  duration: number,
  offset: number,
  context: DefaultContext,
): Transition | null {
  const def = byType.get(type);
  if (!def) return null;
  return {
    id: newId(),
    type,
    duration,
    offset,
    reversed: false,
    params: Object.fromEntries(def.params.map((p) => [p.key, paramDefault(p, context)])),
  };
}

/** Every setting's value; ones the transition lacks take their defaults. */
export function transitionValues(transition: Transition, context: DefaultContext): Values {
  const def = byType.get(transition.type);
  const values: Values = {};
  for (const p of def?.params ?? [])
    values[p.key] = transition.params[p.key] ?? paramDefault(p, context);
  return values;
}
