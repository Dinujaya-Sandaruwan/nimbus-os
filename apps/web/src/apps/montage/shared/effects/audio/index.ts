/** Every audio effect a clip can be given, as the Effects panel lists them. */
import type { EffectDef } from '../types';
import { AMPLITUDE_EFFECTS } from './amplitude';
import { FILTER_EFFECTS } from './filters';

export const AUDIO_EFFECTS: readonly EffectDef[] = [...AMPLITUDE_EFFECTS, ...FILTER_EFFECTS];
