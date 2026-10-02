/**
 * The graphics on screen at a frame, and where each of their layers lies
 * in the sequence, so the Program monitor can box, pick and edit them.
 */
import { effectContext } from '../edit/effects';
import { newEffect, valuesAt } from '../effects/registry';
import { vec, type Values } from '../effects/types';
import { getSource } from '../model/lookup';
import type { Clip, Effect, Id, Project, Sequence } from '../model/types';
import { apply, IDENTITY, invert, multiply, videoLayersAt, type Matrix } from '../render/layers';
import { anchorAt, layerCorners, travelProgress } from './draw';

export type GraphicLayerType = 'graphic-text' | 'graphic-shape';

export function isGraphicLayer(type: string): type is GraphicLayerType {
  return type === 'graphic-text' || type === 'graphic-shape';
}

export interface PlacedLayer {
  effect: Effect;
  type: GraphicLayerType;
  /** Its settings at this frame. */
  values: Values;
  /** The layer's own pixels, whose origin is its anchor, to graphic pixels. */
  matrix: Matrix;
  /** Its box's corners in sequence pixels, clockwise from top left. */
  corners: [number, number][];
}

export interface PlacedGraphic {
  clip: Clip;
  trackId: Id;
  /** The graphic's size, which its layers are placed in. */
  width: number;
  height: number;
  /** Graphic pixels to sequence pixels, as Motion places it. */
  matrix: Matrix;
  /** The clip's source seconds at this frame, where its settings are read and set. */
  time: number;
  /** Bottom first, as they're drawn. */
  layers: PlacedLayer[];
}

/** A layer's placing: its anchor, then its Rotation and Scale about it. */
export function layerMatrix(
  type: string,
  values: Values,
  frame: { width: number; height: number },
  progress: number,
): Matrix {
  const [x, y] = anchorAt(type, values, frame, progress);
  const scale = (typeof values.scale === 'number' ? values.scale : 100) / 100;
  const angle = ((typeof values.rotation === 'number' ? values.rotation : 0) * Math.PI) / 180;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  return [cos, sin, -sin, cos, x, y];
}

/** The graphic clips showing at `frame`, top track first. */
export function graphicsAt(project: Project, sequence: Sequence, frame: number): PlacedGraphic[] {
  const graphics: PlacedGraphic[] = [];
  for (const layer of videoLayersAt(project, sequence, frame)) {
    const { picture, clip } = layer;
    if (picture.kind !== 'generated' || picture.item.generator !== 'graphic') continue;
    const size = { width: layer.width, height: layer.height };
    const context = { ...size, sequenceWidth: sequence.width, sequenceHeight: sequence.height };
    const progress = travelProgress(clip, frame);
    const layers: PlacedLayer[] = [];
    for (const effect of layer.effects) {
      if (!isGraphicLayer(effect.type)) continue;
      const values = valuesAt(effect, layer.time, context);
      layers.push({
        effect,
        type: effect.type,
        values,
        matrix: layerMatrix(effect.type, values, size, progress),
        corners: layerCorners(effect.type, values, size, progress).map(([x, y]) =>
          apply(layer.matrix, x, y),
        ),
      });
    }
    graphics.unshift({
      clip,
      trackId: layer.trackId,
      ...size,
      matrix: layer.matrix,
      time: layer.time,
      layers,
    });
  }
  return graphics;
}

/** Whether `point` is inside the convex polygon `corners`. */
export function insideCorners(corners: readonly [number, number][], point: [number, number]) {
  let sign = 0;
  for (let i = 0; i < corners.length; i++) {
    const [ax, ay] = corners[i] ?? [0, 0];
    const [bx, by] = corners[(i + 1) % corners.length] ?? [0, 0];
    const cross = (bx - ax) * (point[1] - ay) - (by - ay) * (point[0] - ax);
    if (cross === 0) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return sign !== 0;
}

export interface LayerRef {
  clipId: Id;
  effectId: Id;
}

/** The topmost layer at `point` (sequence pixels), of `type` if given. */
export function layerAt(
  graphics: readonly PlacedGraphic[],
  point: [number, number],
  type?: GraphicLayerType,
): LayerRef | null {
  for (const graphic of graphics)
    for (const layer of [...graphic.layers].reverse())
      if ((!type || layer.type === type) && insideCorners(layer.corners, point))
        return { clipId: graphic.clip.id, effectId: layer.effect.id };
  return null;
}

export function findLayer(graphics: readonly PlacedGraphic[], ref: LayerRef | null) {
  const graphic = graphics.find((g) => g.clip.id === ref?.clipId);
  const layer = graphic?.layers.find((l) => l.effect.id === ref?.effectId);
  return graphic && layer ? { graphic, layer } : null;
}

/** A point in sequence pixels as graphic pixels, or null if Motion flattens the graphic. */
export function toGraphic(
  graphic: PlacedGraphic,
  point: [number, number],
): [number, number] | null {
  const back = invert(graphic.matrix);
  return back ? apply(back, point[0], point[1]) : null;
}

/**
 * A move of `delta` sequence pixels as graphic pixels, which a layer's
 * Position moves by; null if Motion flattens the graphic.
 */
export function graphicDelta(
  graphic: PlacedGraphic,
  delta: [number, number],
): [number, number] | null {
  const [a, b, c, d] = graphic.matrix;
  const back = invert([a, b, c, d, 0, 0]);
  return back ? apply(back, delta[0], delta[1]) : null;
}

/** Where a layer's anchor, which it scales and turns about, is in sequence pixels. */
export function layerAnchor(graphic: PlacedGraphic, layer: PlacedLayer): [number, number] {
  return apply(graphic.matrix, layer.matrix[4], layer.matrix[5]);
}

/** A layer's own pixels to sequence pixels, for lining an editor up with it. */
export function layerToSequence(graphic: PlacedGraphic, layer: PlacedLayer): Matrix {
  return multiply(graphic.matrix, layer.matrix);
}

/** The graphic among `graphics` that's selected, which new layers go on. */
export function selectedGraphic(
  graphics: readonly PlacedGraphic[],
  selectedClips: readonly Id[],
): PlacedGraphic | undefined {
  return graphics.find((g) => selectedClips.includes(g.clip.id));
}

/**
 * How a text layer about to be typed at `at` (sequence pixels) would lie:
 * its settings, and its own pixels to sequence pixels. It goes on
 * `graphic`, or on a new graphic the size of the sequence.
 */
export function textPreview(
  graphic: PlacedGraphic | undefined,
  sequence: Sequence,
  at: [number, number],
): { values: Values; matrix: Matrix } | null {
  const size = graphic ?? sequence;
  const context = {
    width: size.width,
    height: size.height,
    sequenceWidth: sequence.width,
    sequenceHeight: sequence.height,
  };
  const effect = newEffect('graphic-text', context);
  const position = graphic ? toGraphic(graphic, at) : at;
  if (!effect || !position) return null;
  const values = { ...valuesAt(effect, 0, context), text: '', position };
  const layer = layerMatrix('graphic-text', values, size, 0);
  return { values, matrix: multiply(graphic?.matrix ?? IDENTITY, layer) };
}

/** Whether a clip is a graphic, whose layers the Essential Graphics panel edits. */
export function isGraphicClip(project: Project, clip: Clip): boolean {
  const item = getSource(project, clip.sourceId);
  return item?.kind === 'generated' && item.generator === 'graphic';
}

export interface GraphicLayer {
  effect: Effect;
  type: GraphicLayerType;
  /** Its settings at `time`. */
  values: Values;
}

/** A graphic clip's layers, hidden ones too, bottom first, with their settings at `time` (source seconds). */
export function clipLayers(
  project: Project,
  sequence: Sequence,
  clip: Clip,
  time: number,
): GraphicLayer[] {
  const context = effectContext(project, sequence, clip);
  return clip.effects.flatMap((effect) =>
    isGraphicLayer(effect.type)
      ? [{ effect, type: effect.type, values: valuesAt(effect, time, context) }]
      : [],
  );
}

export type Alignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** The Position that lines a layer's box up with an edge or the middle of its graphic, `frame`. */
export function alignedPosition(
  type: GraphicLayerType,
  values: Values,
  frame: { width: number; height: number },
  how: Alignment,
): [number, number] {
  const corners = layerCorners(type, { ...values, travel: 'none' }, frame, 0);
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const [left, right, top, bottom] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const [x = 0, y = 0] = vec(values, 'position', [frame.width / 2, frame.height / 2]);
  switch (how) {
    case 'left':
      return [x - left, y];
    case 'center':
      return [x + frame.width / 2 - (left + right) / 2, y];
    case 'right':
      return [x + frame.width - right, y];
    case 'top':
      return [x, y - top];
    case 'middle':
      return [x, y + frame.height / 2 - (top + bottom) / 2];
    case 'bottom':
      return [x, y + frame.height - bottom];
  }
}
