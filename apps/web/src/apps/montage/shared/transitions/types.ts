/**
 * What a transition is: its settings, and how it mixes the clip going out
 * into the one coming in, on the GPU for video and as a pair of gains for
 * audio. Clips store only a transition's type and setting values.
 */
import type { ParamDef, Values } from '../effects/types';
import type { Uniform } from '../render/compositor';

export interface TransitionDef {
  type: string;
  name: string;
  category: 'video' | 'audio';
  /** The Effects panel folder, e.g. `Dissolve`. */
  group: string;
  params: readonly ParamDef[];
  /**
   * Video: a pass mixing `u_input` (going out) into `u_input1` (coming in)
   * as `u_progress` goes from 0 to 1.
   */
  shader?: string;
  /** Video: the shader's other uniforms; `scale` is target pixels per sequence pixel. */
  uniforms?: (values: Values, scale: number) => Record<string, Uniform>;
  /** Audio: the gains of the clip going out and the one coming in, part way through. */
  gains?: (progress: number) => readonly [number, number];
}
