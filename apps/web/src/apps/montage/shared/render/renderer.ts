/**
 * Renders a sequence frame: fetches every layer's picture (decoding video,
 * drawing generated items, rendering nested sequences), then composites the
 * stack bottom up on the GPU. `FrameRenderer` shows frames on a monitor,
 * skipping ones the playhead has already left behind.
 */
import { stillFrame, videoFrame, type Picture } from '../media/frames';
import type { Project, Sequence } from '../model/types';
import type { Compositor, Target } from './compositor';
import { generatedFrame } from './generated';
import { multiply, videoLayersAt, type Matrix, type VideoLayer } from './layers';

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
  project: Project,
  layer: VideoLayer,
  scale: number,
  key: string,
): Promise<Picture | Target | null> {
  const { picture } = layer;
  const route = `${key}/${layer.clip.id}`;
  try {
    switch (picture.kind) {
      case 'media':
        if (picture.still) return await stillFrame(picture.path);
        return await videoFrame(route, picture.path, picture.time, decodeWidth(layer, scale));
      case 'generated':
        return generatedFrame(picture.item, picture.time);
      case 'sequence':
        return await composite(compositor, project, picture.sequence, picture.layers, scale, route);
      case 'adjustment':
        return null;
    }
  } catch {
    return picture.kind === 'media' ? offlinePicture(layer.width, layer.height) : null;
  }
}

function isTarget(picture: Picture | Target): picture is Target {
  return 'framebuffer' in picture;
}

/** Composites loaded layers into a new target the size of `sequence` × `scale`. */
function draw(compositor: Compositor, sequence: Sequence, loaded: Loaded[], scale: number): Target {
  const width = sequence.width * scale;
  const height = sequence.height * scale;
  let result = compositor.target(width, height);
  const toTarget: Matrix = [scale, 0, 0, scale, 0, 0];
  for (const { layer, picture } of loaded) {
    // Adjustment layers apply their effects to what's below; with none yet, they change nothing.
    if (!picture) continue;
    const texture = isTarget(picture) ? picture : compositor.upload(picture);
    const layerTarget = compositor.target(width, height);
    compositor.drawTransformed(
      texture,
      layer.width,
      layer.height,
      multiply(toTarget, layer.matrix),
      1,
      layerTarget,
    );
    if (isTarget(picture)) compositor.release(picture);
    const next = compositor.target(width, height);
    compositor.blend(result, layerTarget, layer.blendMode, layer.opacity, next);
    compositor.release(result);
    compositor.release(layerTarget);
    result = next;
  }
  return result;
}

async function composite(
  compositor: Compositor,
  project: Project,
  sequence: Sequence,
  layers: VideoLayer[],
  scale: number,
  key: string,
): Promise<Target> {
  const pictures = await Promise.all(
    layers.map((layer) => load(compositor, project, layer, scale, key)),
  );
  return draw(
    compositor,
    sequence,
    layers.map((layer, i) => ({ layer, picture: pictures[i] ?? null })),
    scale,
  );
}

/**
 * The frame of `sequence` at `frame`, `scale` times its size (1 for full
 * resolution, 0.5 for half). The caller releases the target.
 */
export function renderFrame(
  compositor: Compositor,
  project: Project,
  sequence: Sequence,
  frame: number,
  scale = 1,
  key = 'main',
): Promise<Target> {
  const layers = videoLayersAt(project, sequence, frame);
  return composite(compositor, project, sequence, layers, scale, `${key}:${sequence.id}`);
}

export interface FrameRequest {
  project: Project;
  sequence: Sequence;
  frame: number;
  scale: number;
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
        const { project, sequence, frame, scale } = request;
        const target = await renderFrame(
          this.compositor,
          project,
          sequence,
          frame,
          scale,
          this.key,
        );
        this.compositor.present(target);
        this.onShown?.(target, request);
        this.compositor.release(target);
      } catch (error) {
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
