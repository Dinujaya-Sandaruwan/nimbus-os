/**
 * What a tool is in the middle of, shown over the canvas until it is
 * finished or cancelled.
 */
import type { Doc } from '../engine/document';
import type { Pixels, Point, Rect } from '../engine/pixels';

export type Quad = [Point, Point, Point, Point];

export interface TransformState {
  kind: 'transform';
  /** The document before the pixels were lifted, to cancel back to. */
  before: Doc;
  /** The layer being transformed, and what it looked like. */
  layerId: string;
  source: Pixels;
  sourceRect: Rect;
  /** Where the corners are now: top-left, top-right, bottom-right, bottom-left. */
  quad: Quad;
  /** Pixels lifted from a selection sit on their own until committed. */
  floating: boolean;
  label: string;
}

export type Interaction =
  | { kind: 'marquee'; rect: Rect; ellipse: boolean }
  | { kind: 'lasso'; points: Point[] }
  | { kind: 'polygon'; points: Point[]; cursor: Point | null }
  | { kind: 'crop'; rect: Rect }
  | { kind: 'gradient'; from: Point; to: Point }
  | { kind: 'shape'; rect: Rect }
  | { kind: 'zoom-box'; rect: Rect }
  | { kind: 'text'; layerId: string | null; at: Point }
  | TransformState;

/** Interactions that wait for Enter or Escape once the pointer is up. */
export const isPending = (interaction: Interaction | null): boolean =>
  interaction?.kind === 'crop' ||
  interaction?.kind === 'transform' ||
  interaction?.kind === 'polygon' ||
  interaction?.kind === 'text';
