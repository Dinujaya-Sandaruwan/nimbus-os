/**
 * What a sequence shows at a frame, as a stack of layers from the bottom
 * track up: which picture each one draws, where Motion puts it, and how it
 * blends. The compositor draws the stack; nothing here touches pixels.
 */
import { sourceSize } from '../model/create';
import { cameraOf, cameraView } from '../model/cameras';
import { clipAt, getSource, sourceDuration, sourceStart, sourceTime } from '../model/lookup';
import { transitionAt, transitionProgress } from '../model/transitions';
import type {
  Clip,
  Effect,
  GeneratedItem,
  Id,
  Mask,
  Project,
  Sequence,
  Track,
  Transition,
} from '../model/types';
import { secondsToFrames } from '../time';
import { boolAt, effectOf, numberAt, pointAt, stringAt } from './params';
import { pictureTime } from './remap';

/** A 2D affine transform [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export type LayerPicture =
  /**
   * A frame of a video (or a still image) file, at `time` seconds into the
   * file; `proxy` is its small copy, if it has one.
   */
  | { kind: 'media'; path: string; proxy: string | null; time: number; still: boolean }
  | { kind: 'generated'; item: GeneratedItem; time: number }
  /** A nested sequence, drawn from its own stack of layers. */
  | { kind: 'sequence'; sequence: Sequence; frame: number; layers: VideoLayer[] }
  /** An adjustment layer: its effects apply to everything under it. */
  | { kind: 'adjustment' }
  /**
   * A transition part way (`progress`, 0 to 1) from one clip's layer to
   * the next; either side is missing on a one-sided transition.
   */
  | {
      kind: 'transition';
      transition: Transition;
      progress: number;
      from: VideoLayer | null;
      to: VideoLayer | null;
    };

export interface VideoLayer {
  clip: Clip;
  trackId: Id;
  picture: LayerPicture;
  /** The picture's own size in pixels, which the anchor point is measured in. */
  width: number;
  height: number;
  /** Source pixels to sequence pixels. */
  matrix: Matrix;
  /** 0 to 1. */
  opacity: number;
  blendMode: string;
  /**
   * Seconds into the clip's source at this frame, where its keyframes live.
   * The picture may show another moment when Time Remapping is keyframed.
   */
  time: number;
  /** The clip's enabled effects other than Motion and Opacity, top first. */
  effects: Effect[];
  /** Opacity's masks, which limit what of the clip shows. */
  masks: Mask[];
}

export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function invert(m: Matrix): Matrix | null {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 1e-12) return null;
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

export function apply(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/**
 * Where Motion puts a picture: its anchor point lands on the position,
 * scaled (height by Scale, width by Scale Width unless uniform) and turned
 * clockwise by Rotation degrees around it.
 */
export function motionMatrix(
  motion: Effect | undefined,
  time: number,
  sequence: Sequence,
  size: { width: number; height: number },
): Matrix {
  const [px, py] = pointAt(motion, 'position', time, [sequence.width / 2, sequence.height / 2]);
  const [ax, ay] = pointAt(motion, 'anchor', time, [size.width / 2, size.height / 2]);
  const scale = numberAt(motion, 'scale', time, 100) / 100;
  const uniform = boolAt(motion, 'uniformScale', true);
  const sx = uniform ? scale : numberAt(motion, 'scaleWidth', time, 100) / 100;
  const sy = scale;
  const angle = (numberAt(motion, 'rotation', time, 0) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Translate(position) · Rotate · Scale · Translate(-anchor).
  const a = cos * sx;
  const b = sin * sx;
  const c = -sin * sy;
  const d = cos * sy;
  return [a, b, c, d, px - (a * ax + c * ay), py - (b * ax + d * ay)];
}

/** Nested sequences deeper than this draw nothing, which also stops a sequence nesting itself. */
const MAX_DEPTH = 8;

function layerFor(
  project: Project,
  sequence: Sequence,
  clip: Clip,
  trackId: Id,
  frame: number,
  depth: number,
): VideoLayer | null {
  const item = getSource(project, clip.sourceId);
  if (!item) return null;
  const time = sourceTime(clip, sequence, frame);
  // Time Remapping picks the frame shown; keyframes stay on the clip's own time.
  const at = pictureTime(clip, sequence, frame);
  let picture: LayerPicture;
  if (item.kind === 'media') {
    if (!item.info.hasVideo) return null;
    // Transitions show clips past their ends; without media there, the last frame holds.
    const first = sourceStart(item);
    const shown = Math.max(first, Math.min(first + sourceDuration(item) - 0.001, at));
    picture = {
      kind: 'media',
      path: item.path,
      proxy: item.proxy ?? null,
      time: shown,
      still: item.info.still,
    };
  } else if (item.kind === 'generated') {
    if (item.generator === 'transparent-video') return null;
    picture =
      item.generator === 'adjustment-layer'
        ? { kind: 'adjustment' }
        : { kind: 'generated', item, time: at };
  } else {
    if (depth >= MAX_DEPTH) return null;
    const nestedFrame = secondsToFrames(at, item.rate);
    const camera = cameraOf(clip, item);
    const shown = camera === null ? item : cameraView(item, camera);
    picture = {
      kind: 'sequence',
      sequence: shown,
      frame: nestedFrame,
      layers: videoLayersAt(project, shown, nestedFrame, depth + 1),
    };
  }
  const size = sourceSize(item);
  const motion = effectOf(clip, 'motion');
  const opacity = effectOf(clip, 'opacity');
  return {
    clip,
    trackId,
    picture,
    width: size.width,
    height: size.height,
    matrix: motionMatrix(motion, time, sequence, size),
    opacity: Math.min(1, Math.max(0, numberAt(opacity, 'opacity', time, 100) / 100)),
    blendMode: stringAt(opacity, 'blendMode', 'normal'),
    time,
    effects: clip.effects.filter((e) => e.enabled && !e.intrinsic),
    masks: opacity?.masks ?? [],
  };
}

/** What `track` shows at `frame`, if anything. */
function layerOnTrack(
  project: Project,
  sequence: Sequence,
  track: Track,
  frame: number,
  depth: number,
): VideoLayer | null {
  const span = transitionAt(track, frame);
  if (span) {
    const side = (clip: Clip | null) =>
      clip?.enabled ? layerFor(project, sequence, clip, track.id, frame, depth) : null;
    const from = side(span.from);
    const to = side(span.to);
    const clip = span.to ?? span.from;
    if ((from || to) && clip) {
      return {
        clip,
        trackId: track.id,
        picture: {
          kind: 'transition',
          transition: span.transition,
          progress: transitionProgress(span, frame),
          from,
          to,
        },
        width: sequence.width,
        height: sequence.height,
        matrix: IDENTITY,
        opacity: 1,
        blendMode: 'normal',
        time: 0,
        effects: [],
        masks: [],
      };
    }
    return null;
  }
  const clip = clipAt(track, frame);
  if (!clip?.enabled) return null;
  const layer = layerFor(project, sequence, clip, track.id, frame, depth);
  return layer && layer.opacity > 0 ? layer : null;
}

/**
 * The layers showing at `frame`, bottom (V1) first. Tracks with output off are
 * left out, unless a showing layer's Track Matte Key uses one: hiding the matte
 * is how people keep it from being seen, and it must still do its cutting.
 */
export function videoLayersAt(
  project: Project,
  sequence: Sequence,
  frame: number,
  depth = 0,
): VideoLayer[] {
  const on = (tracks: readonly Track[]) =>
    tracks.flatMap((track) => layerOnTrack(project, sequence, track, frame, depth) ?? []);
  const showing = on(sequence.videoTracks.filter((track) => track.output));
  const mattes = matteTracks(showing);
  if (!sequence.videoTracks.some((track) => !track.output && mattes.has(track.id))) return showing;
  return on(sequence.videoTracks.filter((track) => track.output || mattes.has(track.id)));
}

/** How a layer's Track Matte Key cuts it: by `track`'s alpha or luma, reversed or not. */
export interface TrackMatte {
  track: Id;
  luma: boolean;
  reverse: boolean;
}

/**
 * The layer's Track Matte Key, if it names another track. A transition
 * takes the one on the clip it's going to (or coming from, at the end).
 */
export function trackMatteOf(layer: VideoLayer): TrackMatte | null {
  const { picture } = layer;
  if (picture.kind === 'transition') {
    const side = picture.to ?? picture.from;
    return side ? trackMatteOf(side) : null;
  }
  const effect = layer.effects.find((e) => e.type === 'track-matte-key');
  const track = stringAt(effect, 'matte', '');
  if (!effect || !track || track === layer.trackId) return null;
  return {
    track,
    luma: stringAt(effect, 'composite', 'alpha') === 'luma',
    reverse: boolAt(effect, 'reverse', false),
  };
}

/** The tracks layers use as mattes, which show only through them. */
export function matteTracks(layers: readonly VideoLayer[]): Set<Id> {
  const tracks = new Set<Id>();
  for (const layer of layers) {
    const matte = trackMatteOf(layer);
    if (matte) tracks.add(matte.track);
  }
  return tracks;
}

/** Every media file a stack of layers reads, nested ones included. */
export function layerPaths(layers: VideoLayer[]): string[] {
  const paths = new Set<string>();
  const visit = (list: VideoLayer[]) => {
    for (const { picture } of list) {
      if (picture.kind === 'media') paths.add(picture.path);
      if (picture.kind === 'sequence') visit(picture.layers);
      if (picture.kind === 'transition')
        visit([picture.from, picture.to].filter((side) => side !== null));
    }
  };
  visit(layers);
  return [...paths];
}
