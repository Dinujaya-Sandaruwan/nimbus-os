/**
 * Renders a sequence frame: fetches every layer's picture (decoding video,
 * drawing generated items, rendering nested sequences), then composites the
 * stack bottom up on the GPU. Each clip's effects run on its own picture
 * before Motion places it; adjustment layers run theirs on what's below,
 * and Track Matte Key cuts a layer by another track drawn on its own.
 * `FrameRenderer` shows frames on a monitor, skipping ones the playhead
 * has already left behind.
 */
import { captionPicture } from '../captions/draw';
import { stillFrame, videoFrame, type Picture } from '../media/frames';
import type { Id, Project, Sequence } from '../model/types';
import type { Compositor, Target } from './compositor';
import { applyEffects, hasEffects, type EffectFrame } from './effects';
import { generatedFrame } from './generated';
import {
  matteTracks,
  multiply,
  trackMatteOf,
  videoLayersAt,
  type Matrix,
  type VideoLayer,
} from './layers';
import { cutByMask, maskTexture } from './masks';
import { cutByMatte } from './matte';
import { transitionPass } from './transition';

/** A layer with its picture fetched. */
interface Loaded {
  layer: VideoLayer;
  picture: Picture | Target | null;
}

const offline = new Map<string, Picture>();

/** Media that can't be read shows this, like Premiere's Media Offline frame. */
function offlinePicture(width: number, height: number): Picture {
  const size = `${String(width)}x${String(height)}`;
  const known = offline.get(size);
  if (known) return known;
  const surface = new OffscreenCanvas(Math.max(1, width), Math.max(1, height));
  const context = surface.getContext('2d');
  if (context) {
    context.fillStyle = '#b3141b';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#fff';
    context.font = `${String(Math.round(height / 12))}px sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('Media Offline', width / 2, height / 2);
  }
  const picture = { image: surface, width: surface.width, height: surface.height };
  offline.set(size, picture);
  return picture;
}

/**
 * How wide to decode a picture: its own width, halved while it would still
 * cover the pixels it lands on. Halving in steps keeps a scaling clip from
 * opening a new decoder every frame.
 */
function decodeWidth(layer: VideoLayer, scale: number): number {
  const m = layer.matrix;
  const shown = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) * scale;
  let width = layer.width;
  while (width / 2 >= layer.width * shown && width / 2 >= 64) width /= 2;
  return Math.round(width);
}

async function load(
  compositor: Compositor,
  frame: Frame,
  layer: VideoLayer,
  key: string,
): Promise<Picture | Target | null> {
  const { scale } = frame;
  const { picture } = layer;
  const route = `${key}/${layer.clip.id}`;
  try {
    switch (picture.kind) {
      case 'media': {
        if (picture.still) return await stillFrame(picture.path);
        const width = decodeWidth(layer, scale);
        // A proxy that can't be read gives way to the file itself.
        if (frame.proxies && picture.proxy) {
          const proxy = await videoFrame(route, picture.proxy, picture.time, width).catch(
            () => null,
          );
          if (proxy) return proxy;
        }
        return await videoFrame(route, picture.path, picture.time, width);
      }
      case 'generated':
        return generatedFrame(picture.item, picture.time);
      case 'sequence':
        return await composite(
          compositor,
          { ...frame, sequence: picture.sequence, frame: picture.frame, partial: false },
          picture.layers,
          route,
        );
      case 'adjustment':
        return null;
      case 'transition': {
        // Each side is drawn on its own the size of the sequence, then the two are mixed.
        const side = (layer: VideoLayer | null) =>
          layer
            ? composite(compositor, { ...frame, partial: true }, [layer], key)
            : Promise.resolve(null);
        const [from, to] = await Promise.all([side(picture.from), side(picture.to)]);
        return transitionPass(compositor, frame.sequence, picture, from, to, scale);
      }
    }
  } catch {
    return picture.kind === 'media' ? offlinePicture(layer.width, layer.height) : null;
  }
}

function isTarget(picture: Picture | Target): picture is Target {
  return 'framebuffer' in picture;
}

/** Where a frame's layers come from, for effects that need to know. */
interface Frame {
  project: Project;
  sequence: Sequence;
  frame: number;
  /** Target pixels per sequence pixel. */
  scale: number;
  /**
   * Only some of the frame's layers are drawn (a transition's side, or a
   * matte), so Track Matte Key has no other tracks to cut by; the whole
   * frame's draw does it.
   */
  partial?: boolean;
  /** Video plays from its proxies, where it has them. */
  proxies?: boolean;
}

function effectFrame(frame: Frame, layer: VideoLayer): EffectFrame {
  return {
    project: frame.project,
    sequence: frame.sequence,
    clip: layer.clip,
    frame: frame.frame,
    time: layer.time,
    size: {
      width: layer.width,
      height: layer.height,
      sequenceWidth: frame.sequence.width,
      sequenceHeight: frame.sequence.height,
    },
  };
}

/**
 * Target pixels per picture pixel for a clip's own effects: as fine as it
 * shows on screen, never finer than the picture, and not so coarse that
 * a tiny picture turns to mush.
 */
function sourceScale(layer: VideoLayer, scale: number): number {
  const m = layer.matrix;
  const shown = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) * scale;
  return Math.min(1, Math.max(shown, 64 / Math.max(layer.width, layer.height)));
}

/**
 * The layer's picture with its own effects and Opacity masks applied, at
 * `k` target pixels per picture pixel, or null if it has none to apply.
 */
function sourcePass(
  compositor: Compositor,
  frame: Frame,
  layer: VideoLayer,
  texture: Target | WebGLTexture,
  k: number,
): Target | null {
  const effects = hasEffects(layer.effects, 'source');
  if (!effects && !layer.masks.length) return null;
  const picture = compositor.target(layer.width * k, layer.height * k);
  compositor.drawTransformed(texture, layer.width, layer.height, [k, 0, 0, k, 0, 0], 1, picture);
  let result = applyEffects(
    compositor,
    picture,
    layer.effects,
    'source',
    k,
    effectFrame(frame, layer),
  );
  if (result !== picture) compositor.release(picture);
  if (layer.masks.length) {
    const mask = maskTexture(compositor, layer.masks, layer.time, result.width, result.height, k);
    const cut = cutByMask(compositor, result, mask);
    compositor.release(result);
    result = cut;
  }
  return result;
}

/** An adjustment layer: its effects applied to everything composited so far. */
function adjust(compositor: Compositor, frame: Frame, layer: VideoLayer, below: Target): Target {
  const info = effectFrame(frame, layer);
  let adjusted = below;
  for (const stage of ['source', 'layer'] as const) {
    const next = applyEffects(compositor, adjusted, layer.effects, stage, frame.scale, info);
    if (adjusted !== below && next !== adjusted) compositor.release(adjusted);
    adjusted = next;
  }
  if (layer.masks.length) {
    const mask = maskTexture(
      compositor,
      layer.masks,
      layer.time,
      below.width,
      below.height,
      frame.scale,
    );
    const cut = cutByMask(compositor, adjusted, mask);
    if (adjusted !== below) compositor.release(adjusted);
    adjusted = cut;
  }
  if (adjusted === below && layer.blendMode === 'normal') return below;
  const out = compositor.target(below.width, below.height);
  compositor.blend(below, adjusted, layer.blendMode, layer.opacity, out);
  if (adjusted !== below) compositor.release(adjusted);
  compositor.release(below);
  return out;
}

/**
 * Each track a Track Matte Key uses, drawn on its own (empty where it has
 * no clip). Those tracks then show only through the layers they cut.
 */
function drawMattes(compositor: Compositor, frame: Frame, loaded: Loaded[]): Map<Id, Target> {
  const mattes = new Map<Id, Target>();
  if (frame.partial) return mattes;
  for (const track of matteTracks(loaded.map((l) => l.layer))) {
    const own = loaded.filter((l) => l.layer.trackId === track);
    mattes.set(track, draw(compositor, { ...frame, partial: true }, own));
  }
  return mattes;
}

/** Composites loaded layers into a new target the size of the sequence × `scale`. */
function draw(compositor: Compositor, frame: Frame, loaded: Loaded[]): Target {
  const { sequence, scale } = frame;
  const width = sequence.width * scale;
  const height = sequence.height * scale;
  const mattes = drawMattes(compositor, frame, loaded);
  let result = compositor.target(width, height);
  const toTarget: Matrix = [scale, 0, 0, scale, 0, 0];
  for (const { layer, picture } of loaded) {
    if (mattes.has(layer.trackId)) continue;
    if (layer.picture.kind === 'adjustment') {
      result = adjust(compositor, frame, layer, result);
      continue;
    }
    if (!picture) continue;
    const texture = isTarget(picture) ? picture : compositor.upload(picture);
    const k = sourceScale(layer, scale);
    const changed = sourcePass(compositor, frame, layer, texture, k);
    let layerTarget = compositor.target(width, height);
    compositor.drawTransformed(
      changed ?? texture,
      layer.width,
      layer.height,
      multiply(toTarget, layer.matrix),
      1,
      layerTarget,
    );
    if (changed) compositor.release(changed);
    if (isTarget(picture)) compositor.release(picture);
    if (hasEffects(layer.effects, 'layer')) {
      const placed = applyEffects(
        compositor,
        layerTarget,
        layer.effects,
        'layer',
        scale,
        effectFrame(frame, layer),
      );
      if (placed !== layerTarget) compositor.release(layerTarget);
      layerTarget = placed;
    }
    const matte = frame.partial ? null : trackMatteOf(layer);
    const matteTarget = matte && mattes.get(matte.track);
    if (matte && matteTarget) {
      const cut = cutByMatte(compositor, layerTarget, matteTarget, matte);
      compositor.release(layerTarget);
      layerTarget = cut;
    }
    const next = compositor.target(width, height);
    compositor.blend(result, layerTarget, layer.blendMode, layer.opacity, next);
    compositor.release(result);
    compositor.release(layerTarget);
    result = next;
  }
  for (const matte of mattes.values()) compositor.release(matte);
  return result;
}

async function composite(
  compositor: Compositor,
  frame: Frame,
  layers: VideoLayer[],
  key: string,
): Promise<Target> {
  const pictures = await Promise.all(layers.map((layer) => load(compositor, frame, layer, key)));
  return draw(
    compositor,
    frame,
    layers.map((layer, i) => ({ layer, picture: pictures[i] ?? null })),
  );
}

/** Draws the caption showing at the frame, if any, over `picture`. */
function drawCaption(compositor: Compositor, frame: Frame, picture: Target, key: string): Target {
  const caption = captionPicture(frame.sequence, frame.frame, frame.scale, key);
  if (!caption) return picture;
  const layer = compositor.target(picture.width, picture.height);
  const texture = compositor.upload(caption);
  compositor.drawTransformed(texture, caption.width, caption.height, [1, 0, 0, 1, 0, 0], 1, layer);
  const out = compositor.target(picture.width, picture.height);
  compositor.blend(picture, layer, 'normal', 1, out);
  compositor.release(layer);
  compositor.release(picture);
  return out;
}

export interface FrameRequest {
  project: Project;
  sequence: Sequence;
  frame: number;
  /** Target pixels per sequence pixel: 1 for full resolution, 0.5 for half. */
  scale: number;
  /** Draw the shown caption track's captions over the picture. */
  captions?: boolean;
  /** Play video from its proxies, where it has them. */
  proxies?: boolean;
}

/**
 * The frame a request asks for; `key` names who is reading media (a
 * monitor, or an export), so each keeps its own place in the files. The
 * caller releases the target.
 */
export async function renderFrame(
  compositor: Compositor,
  { captions = false, ...request }: FrameRequest,
  key = 'main',
): Promise<Target> {
  const { project, sequence, frame } = request;
  const layers = videoLayersAt(project, sequence, frame);
  const picture = await composite(compositor, request, layers, `${key}:${sequence.id}`);
  return captions ? drawCaption(compositor, request, picture, key) : picture;
}

/**
 * Shows frames on a compositor's canvas. While one renders, newer requests
 * replace each other and only the latest is drawn next, so scrubbing and
 * playback never queue up stale frames.
 */
export class FrameRenderer {
  private busy = false;
  private pending: FrameRequest | null = null;
  /** Called with each frame shown, while its target is still alive (for scopes). */
  onShown: ((target: Target, request: FrameRequest) => void) | null = null;

  constructor(
    readonly compositor: Compositor,
    private readonly key: string,
  ) {}

  show(request: FrameRequest) {
    this.pending = request;
    if (!this.busy) void this.run();
  }

  private take(): FrameRequest | null {
    const request = this.pending;
    this.pending = null;
    return request;
  }

  private async run() {
    this.busy = true;
    for (let request = this.take(); request; request = this.take()) {
      // A closed monitor's compositor has let its context go; nothing more to draw.
      if (this.compositor.gl.isContextLost()) break;
      try {
        const target = await renderFrame(this.compositor, request, this.key);
        this.compositor.present(target);
        this.onShown?.(target, request);
        this.compositor.release(target);
      } catch (error) {
        // The monitor closed mid-frame, so the failure is only its context going away.
        if (this.compositor.gl.isContextLost()) break;
        console.error('Montage could not render a frame.', error);
      }
    }
    this.busy = false;
  }

  /** Clears the canvas to black, e.g. when no sequence is open. */
  blank() {
    this.pending = null;
    const { gl } = this.compositor;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
}
