/**
 * What a tool is in the middle of, shown over the canvas until it is
 * finished or cancelled.
 */
import type { Doc, TextSpec } from '../engine/document';
import type { Mask } from '../engine/mask';
import type { Pixels, Point, Rect } from '../engine/pixels';
import type { Quad } from '../engine/quad';

export type { Quad };

export interface TransformState {
  kind: 'transform';
  /** The document before the pixels were lifted, to cancel back to. */
  before: Doc;
  /**
   * What to draw under the pixels while transforming: `before`, or with a
   * floating layer (id `layerId`) lifted out of the target layer.
   */
  base: Doc;
  /** The layer whose pixels move, and the layer they go back into. */
  layerId: string;
  targetId: string;
  source: Pixels;
  sourceRect: Rect;
  /** Where the corners are now: top-left, top-right, bottom-right, bottom-left. */
  quad: Quad;
  /** Pixels lifted from a selection sit on their own until committed. */
  floating: boolean;
  label: string;
  /** The selection when the pixels were lifted; it follows the transform. */
  selection: Mask | null;
}

export type Interaction =
  | { kind: 'marquee'; rect: Rect; ellipse: boolean }
  | { kind: 'lasso'; points: Point[] }
  | { kind: 'polygon'; points: Point[]; cursor: Point | null }
  | { kind: 'crop'; rect: Rect }
  | { kind: 'gradient'; from: Point; to: Point }
  | { kind: 'shape'; rect: Rect }
  | { kind: 'zoom-box'; rect: Rect }
  | { kind: 'text'; layerId: string | null; spec: TextSpec }
  | TransformState;

/** Interactions that wait for Enter or Escape once the pointer is up. */
export const isPending = (interaction: Interaction | null): boolean =>
  interaction?.kind === 'crop' ||
  interaction?.kind === 'transform' ||
  interaction?.kind === 'polygon' ||
  interaction?.kind === 'text';
