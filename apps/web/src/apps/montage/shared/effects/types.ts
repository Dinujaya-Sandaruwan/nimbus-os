/**
 * What an effect is: its settings as the Effect Controls panel lists them,
 * and for video effects, how it changes a picture on the GPU. Clips store
 * only an effect's type and setting values; everything else comes from
 * these definitions.
 */
import type { Compositor, Target, Uniform } from '../render/compositor';
import type { Clip, ParamValue, Project, Sequence, TrackKind } from '../model/types';

export type ParamKind =
  /** A number, shown as a scrubbable value with a slider between `min` and `max`. */
  | 'number'
  /** Degrees. */
  | 'angle'
  /** [x, y] in the clip's own pixels (sequence pixels for Motion's Position). */
  | 'point'
  | 'boolean'
  | 'choice'
  /** [r, g, b], each 0 to 1. */
  | 'color'
  | 'text'
  /** A curve's points, [x0, y0, x1, y1, …], each 0 to 1. */
  | 'curve';

/** The picture an effect's defaults are measured against, e.g. to centre a point. */
export interface DefaultContext {
  width: number;
  height: number;
  sequenceWidth: number;
  sequenceHeight: number;
}

export interface ParamDef {
  key: string;
  name: string;
  kind: ParamKind;
  default: ParamValue | ((context: DefaultContext) => ParamValue);
  /** The slider's range; values typed in may go past it unless `hardMin`/`hardMax` say not. */
  min?: number;
  max?: number;
  hardMin?: number;
  hardMax?: number;
  step?: number;
  /** Shown after the value, e.g. `%` or `px`. */
  unit?: string;
  options?: readonly { value: string; label: string }[];
  /** A choice whose options go on to list the sequence's tracks of this kind, by id. */
  tracks?: TrackKind;
  /** Whether it can be keyframed; numbers, angles, points and colours can by default. */
  animatable?: boolean;
  /** Set only from a panel of its own, e.g. Lumetri Color's curves, so Effect Controls leaves it out. */
  hidden?: boolean;
}

export type Values = Record<string, ParamValue>;

/** What a video effect gets to work with while it renders one frame. */
export interface FxContext {
  compositor: Compositor;
  /** Size of the picture being changed, in target pixels. */
  width: number;
  height: number;
  /** Target pixels per pixel of the effect's space, for sizes like blur radii. */
  scale: number;
  /** Seconds of the clip's source. */
  time: number;
  project: Project;
  clip: Clip;
  sequence: Sequence;
  /** The sequence frame being rendered, for Timecode. */
  frame: number;
  /** Runs a pass into a new target of the picture's size (or `size`); it's released after the effect. */
  run(
    fragment: string,
    inputs: (Target | WebGLTexture)[],
    uniforms: Record<string, Uniform>,
    size?: { width: number; height: number },
  ): Target;
  /** A texture of a 2D-canvas picture, e.g. text. */
  upload(image: OffscreenCanvas): WebGLTexture;
  /** A texture of RGBA floats, e.g. a colour lookup table; keep the array to reuse it. */
  table(data: Float32Array, width: number, height: number): WebGLTexture;
}

export type VideoRender = (fx: FxContext, input: Target, values: Values) => Target;

/**
 * An audio effect at work in a Web Audio graph: sound goes into `input`
 * and comes out of `output`. `set` schedules its settings from context
 * time `when` (0 for at once), so they follow keyframes while playing.
 */
export interface AudioFx {
  input: AudioNode;
  output: AudioNode;
  set(values: Values, when: number): void;
  /** Stops any sources of its own, e.g. a pitch shifter's modulators. */
  dispose?(): void;
}

/** Builds an audio effect's nodes in a live or offline context. */
export type AudioRender = (context: BaseAudioContext) => AudioFx;

export interface EffectDef {
  type: string;
  name: string;
  category: 'video' | 'audio';
  /** The Effects panel folder, e.g. `Blur & Sharpen`. */
  group: string;
  params: readonly ParamDef[];
  intrinsic?: boolean;
  /**
   * Where it runs: on the clip's own picture before Motion (as Premiere
   * does), or on the placed layer after it, for shadows and mattes that
   * reach beyond the picture.
   */
  stage?: 'source' | 'layer';
  render?: VideoRender;
  audio?: AudioRender;
}

/** A choice's options in `sequence`, its tracks included for a track choice. */
export function choiceOptions(
  def: ParamDef,
  sequence: Sequence,
): readonly { value: string; label: string }[] {
  const own = def.options ?? [];
  if (!def.tracks) return own;
  const tracks = def.tracks === 'video' ? sequence.videoTracks : sequence.audioTracks;
  return [...own, ...tracks.map((t) => ({ value: t.id, label: t.name }))];
}

export function isAnimatable(def: ParamDef): boolean {
  if (def.animatable !== undefined) return def.animatable;
  return (
    def.kind !== 'boolean' && def.kind !== 'choice' && def.kind !== 'text' && def.kind !== 'curve'
  );
}

export function num(values: Values, key: string, fallback = 0): number {
  const value = values[key];
  return typeof value === 'number' ? value : fallback;
}

export function bool(values: Values, key: string): boolean {
  return values[key] === true;
}

export function str(values: Values, key: string, fallback = ''): string {
  const value = values[key];
  return typeof value === 'string' ? value : fallback;
}

export function vec(values: Values, key: string, fallback: readonly number[]): readonly number[] {
  const value = values[key];
  return Array.isArray(value) && value.length === fallback.length ? value : fallback;
}
