/**
 * Masks: shapes on a clip that limit where an effect applies (or, on
 * Opacity, what of the clip shows). They're drawn with the 2D canvas,
 * which blurs for feather and strokes for expansion, into one alpha
 * picture the compositor mixes with.
 */
import type { Mask } from '../model/types';
import { PASS_HEADER, type Compositor, type Target } from './compositor';
import { paramAt } from './params';

interface Surface {
  canvas: OffscreenCanvas;
  context: OffscreenCanvasRenderingContext2D;
}

/** Two canvases per size (the masks together, and one mask at a time), redrawn each use. */
const surfaces = new Map<string, [Surface, Surface]>();

function surface(width: number, height: number): Surface {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error("Montage can't draw masks here.");
  return { canvas, context };
}

function surfacesFor(width: number, height: number): [Surface, Surface] {
  const key = `${String(width)}x${String(height)}`;
  let found = surfaces.get(key);
  if (!found) {
    if (surfaces.size > 6) surfaces.clear();
    found = [surface(width, height), surface(width, height)];
    surfaces.set(key, found);
  }
  return found;
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' ? value : fallback;
}

/** The mask's points at `time`, as [x, y] pairs in the clip's pixels. */
export function maskPoints(mask: Mask, time: number): [number, number][] {
  const value = paramAt(mask.path, time);
  if (!Array.isArray(value)) return [];
  const flat = value as readonly number[];
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) points.push([flat[i] ?? 0, flat[i + 1] ?? 0]);
  return points;
}

function trace(
  context: OffscreenCanvasRenderingContext2D,
  mask: Mask,
  points: [number, number][],
  scale: number,
) {
  context.beginPath();
  if (mask.shape === 'path') {
    points.forEach(([x, y], i) => {
      if (i === 0) context.moveTo(x * scale, y * scale);
      else context.lineTo(x * scale, y * scale);
    });
    context.closePath();
    return;
  }
  const xs = points.map((p) => p[0] * scale);
  const ys = points.map((p) => p[1] * scale);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  if (mask.shape === 'rectangle') context.rect(left, top, width, height);
  else
    context.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
}

/** Draws one mask, white where it covers, onto a cleared canvas. */
function drawMask(target: Surface, mask: Mask, time: number, scale: number) {
  const { context, canvas } = target;
  context.globalCompositeOperation = 'source-over';
  context.filter = 'none';
  context.globalAlpha = 1;
  context.clearRect(0, 0, canvas.width, canvas.height);
  const points = maskPoints(mask, time);
  if (points.length < 2) return;
  const feather = Math.max(0, num(paramAt(mask.feather, time), 10)) * scale;
  const expansion = num(paramAt(mask.expansion, time), 0) * scale;
  context.fillStyle = '#fff';
  context.strokeStyle = '#fff';
  context.lineJoin = 'round';
  if (feather > 0) context.filter = `blur(${String(feather / 2)}px)`;
  trace(context, mask, points, scale);
  context.fill();
  if (expansion > 0) {
    context.lineWidth = expansion * 2;
    context.stroke();
  } else if (expansion < 0) {
    // Shrinking: rub out a band inside the edge.
    context.globalCompositeOperation = 'destination-out';
    context.lineWidth = -expansion * 2;
    context.stroke();
  }
  context.filter = 'none';
  if (mask.inverted) {
    context.globalCompositeOperation = 'xor';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.globalCompositeOperation = 'source-over';
}

/**
 * The masks' coverage as a texture of `width`×`height`: the union of every
 * mask, each at its own opacity. `scale` is target pixels per clip pixel.
 */
export function maskTexture(
  compositor: Compositor,
  masks: readonly Mask[],
  time: number,
  width: number,
  height: number,
  scale: number,
): WebGLTexture {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const [all, one] = surfacesFor(w, h);
  all.context.globalCompositeOperation = 'source-over';
  all.context.globalAlpha = 1;
  all.context.clearRect(0, 0, w, h);
  for (const mask of masks) {
    drawMask(one, mask, time, scale);
    all.context.globalAlpha = Math.min(1, Math.max(0, num(paramAt(mask.opacity, time), 100) / 100));
    all.context.drawImage(one.canvas, 0, 0);
  }
  all.context.globalAlpha = 1;
  return compositor.upload({ image: all.canvas, width: w, height: h });
}

/** Shows `changed` (u_input1) where the mask (u_input2) covers and `original` (u_input) elsewhere. */
const MASK_MIX = `${PASS_HEADER}
uniform sampler2D u_input1;
uniform sampler2D u_input2;
void main() {
  float cover = texture(u_input2, v_uv).a;
  outColor = mix(texture(u_input, v_uv), texture(u_input1, v_uv), cover);
}
`;

/** Keeps only what the mask (u_input1) covers. */
const MASK_CUT = `${PASS_HEADER}
uniform sampler2D u_input1;
void main() { outColor = texture(u_input, v_uv) * texture(u_input1, v_uv).a; }
`;

export function mixByMask(
  compositor: Compositor,
  original: Target,
  changed: Target,
  mask: WebGLTexture,
): Target {
  const out = compositor.target(original.width, original.height);
  compositor.pass(MASK_MIX, [original, changed, mask], {}, out);
  return out;
}

export function cutByMask(compositor: Compositor, input: Target, mask: WebGLTexture): Target {
  const out = compositor.target(input.width, input.height);
  compositor.pass(MASK_CUT, [input, mask], {}, out);
  return out;
}
