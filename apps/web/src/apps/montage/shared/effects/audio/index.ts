/** Every audio effect a clip can be given, as the Effects panel lists them. */
import type { EffectDef } from '../types';
import { AMPLITUDE_EFFECTS } from './amplitude';
import { DYNAMICS_EFFECTS } from './dynamics';
import { FILTER_EFFECTS } from './filters';
import { TIME_EFFECTS } from './time';

export const AUDIO_EFFECTS: readonly EffectDef[] = [
  ...AMPLITUDE_EFFECTS,
  ...DYNAMICS_EFFECTS,
  ...FILTER_EFFECTS,
  ...TIME_EFFECTS,
];
