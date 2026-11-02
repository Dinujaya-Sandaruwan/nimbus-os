/**
 * Draws everything over the image that isn't part of it: marching ants,
 * guides, the brush outline, and whatever the current tool is doing.
 * Drawn in screen pixels on a canvas the size of the viewport.
 */
import type { Mask } from '../engine/mask';
import { maskOutline } from '../engine/mask-ops';
import type { Point, Rect } from '../engine/pixels';
import type { Interaction, Quad } from '../state/interaction';
import type { Studio } from '../state/store';
import { sizeKey } from '../state/tools';
import { toScreen, type View } from '../state/view';
import { layerBox } from '../tools/move';

export interface OverlayInput {
  state: Studio;
  /** The pointer over the canvas, in viewport coordinates, or null. */
  hover: Point | null;
  /** Moves the ants along. */
  phase: number;
  width: number;
  height: number;
  /** Device pixels per CSS pixel. */
  scale: number;
}

const outlines = new WeakMap<Mask, Path2D>();

/** The selection's edge as a path in document pixels, cached per mask. */
function outlinePath(mask: Mask): Path2D {
  let path = outlines.get(mask);
  if (path) return path;
  path = new Path2D();
  const segments = maskOutline(mask);
  for (let i = 0; i < segments.length; i += 4) {
    path.moveTo(segments[i] ?? 0, segments[i + 1] ?? 0);
    path.lineTo(segments[i + 2] ?? 0, segments[i + 3] ?? 0);
  }
  outlines.set(mask, path);
  return path;
}

/** Strokes a path twice, white under dashed black, so it shows on anything. */
function ants(ctx: CanvasRenderingContext2D, draw: () => void, phase: number, unit = 1): void {
  ctx.lineWidth = unit;
  ctx.setLineDash([]);
  ctx.strokeStyle = '#fff';
  draw();
  ctx.stroke();
  ctx.setLineDash([4 * unit, 4 * unit]);
  ctx.lineDashOffset = -phase * unit;
  ctx.strokeStyle = '#000';
  draw();
  ctx.stroke();
  ctx.setLineDash([]);
}

function screenRect(view: View, rect: Rect): Rect {
  const a = toScreen(view, rect);
  return { x: a.x, y: a.y, width: rect.width * view.zoom, height: rect.height * view.zoom };
}

export function drawHandle(ctx: CanvasRenderingContext2D, p: Point, round = false): void {
  ctx.beginPath();
  if (round) ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
  else ctx.rect(Math.round(p.x) - 3.5, Math.round(p.y) - 3.5, 7, 7);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = '#1473e6';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** The eight handles of a box: corners then edge midpoints. */
export function boxHandles(quad: Quad): Point[] {
  const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const [a, b, c, d] = quad;
  return [a, b, c, d, mid(a, b), mid(b, c), mid(c, d), mid(d, a)];
}

function drawQuad(ctx: CanvasRenderingContext2D, view: View, quad: Quad): void {
  const points = quad.map((p) => toScreen(view, p));
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = '#1473e6';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (const p of boxHandles(points as Quad)) drawHandle(ctx, p);
  const cx = points.reduce((s, p) => s + p.x, 0) / 4;
  const cy = points.reduce((s, p) => s + p.y, 0) / 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.moveTo(cx - 6, cy);
  ctx.lineTo(cx + 6, cy);
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx, cy + 6);
  ctx.strokeStyle = '#1473e6';
  ctx.stroke();
}

function drawCrop(
  ctx: CanvasRenderingContext2D,
  view: View,
  rect: Rect,
  width: number,
  height: number,
): void {
  const r = screenRect(view, rect);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.rect(r.x, r.y, r.width, r.height);
  ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 3; i++) {
    ctx.moveTo(r.x + (r.width * i) / 3, r.y);
    ctx.lineTo(r.x + (r.width * i) / 3, r.y + r.height);
    ctx.moveTo(r.x, r.y + (r.height * i) / 3);
    ctx.lineTo(r.x + r.width, r.y + (r.height * i) / 3);
  }
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
  const quad: Quad = [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y },
    { x: r.x + r.width, y: r.y + r.height },
    { x: r.x, y: r.y + r.height },
  ];
  for (const p of boxHandles(quad)) drawHandle(ctx, p);
}

function drawInteraction(
  ctx: CanvasRenderingContext2D,
  view: View,
  interaction: Interaction,
  input: OverlayInput,
): void {
  const { phase } = input;
  switch (interaction.kind) {
    case 'marquee':
    case 'zoom-box':
    case 'shape': {
      const r = screenRect(view, interaction.rect);
      const ellipse = interaction.kind === 'marquee' && interaction.ellipse;
      ants(
        ctx,
        () => {
          ctx.beginPath();
          if (ellipse) {
            ctx.ellipse(
              r.x + r.width / 2,
              r.y + r.height / 2,
              Math.abs(r.width / 2),
              Math.abs(r.height / 2),
              0,
              0,
              Math.PI * 2,
            );
          } else {
            ctx.rect(
              Math.round(r.x) + 0.5,
              Math.round(r.y) + 0.5,
              Math.round(r.width),
              Math.round(r.height),
            );
          }
        },
        phase,
      );
      return;
    }
    case 'lasso':
    case 'polygon': {
      const points = interaction.points.map((p) => toScreen(view, p));
      if (interaction.kind === 'polygon' && interaction.cursor) {
        points.push(toScreen(view, interaction.cursor));
      }
      ants(
        ctx,
        () => {
          ctx.beginPath();
          points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        },
        phase,
      );
      if (interaction.kind === 'polygon' && points[0]) drawHandle(ctx, points[0], true);
      return;
    }
    case 'crop':
      drawCrop(ctx, view, interaction.rect, input.width, input.height);
      return;
    case 'gradient': {
      const a = toScreen(view, interaction.from);
      const b = toScreen(view, interaction.to);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.stroke();
      drawHandle(ctx, a, true);
      drawHandle(ctx, b, true);
      return;
    }
    case 'transform':
      drawQuad(ctx, view, interaction.quad);
      return;
    case 'text':
      return;
  }
}

function drawGuides(
  ctx: CanvasRenderingContext2D,
  state: Studio,
  width: number,
  height: number,
): void {
  const { view, doc, draftGuide } = state;
  ctx.strokeStyle = 'rgba(0, 210, 255, 0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const moved = draftGuide?.id;
  const guides = doc.guides.filter((guide) => guide.id !== moved);
  if (draftGuide) guides.push(draftGuide);
  for (const guide of guides) {
    if (guide.orientation === 'vertical') {
      const x = Math.round(guide.position * view.zoom + view.x) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    } else {
      const y = Math.round(guide.position * view.zoom + view.y) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
  }
  ctx.stroke();
}

/** A faint grid between pixels when zoomed right in. */
function drawPixelGrid(
  ctx: CanvasRenderingContext2D,
  state: Studio,
  width: number,
  height: number,
): void {
  const { view, doc } = state;
  if (view.zoom < 12) return;
  const x0 = Math.max(0, Math.floor(-view.x / view.zoom));
  const y0 = Math.max(0, Math.floor(-view.y / view.zoom));
  const x1 = Math.min(doc.width, Math.ceil((width - view.x) / view.zoom));
  const y1 = Math.min(doc.height, Math.ceil((height - view.y) / view.zoom));
  ctx.strokeStyle = 'rgba(128, 128, 128, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = x0; x <= x1; x++) {
    const sx = Math.round(x * view.zoom + view.x) + 0.5;
    ctx.moveTo(sx, y0 * view.zoom + view.y);
    ctx.lineTo(sx, y1 * view.zoom + view.y);
  }
  for (let y = y0; y <= y1; y++) {
    const sy = Math.round(y * view.zoom + view.y) + 0.5;
    ctx.moveTo(x0 * view.zoom + view.x, sy);
    ctx.lineTo(x1 * view.zoom + view.x, sy);
  }
  ctx.stroke();
}

function crosshair(ctx: CanvasRenderingContext2D, p: Point, size: number): void {
  ctx.beginPath();
  ctx.moveTo(p.x - size, p.y);
  ctx.lineTo(p.x + size, p.y);
  ctx.moveTo(p.x, p.y - size);
  ctx.lineTo(p.x, p.y + size);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawBrush(ctx: CanvasRenderingContext2D, state: Studio, at: Point): void {
  const key = sizeKey(state.tool);
  if (!key) return;
  const radius = (state.settings[key].size * state.view.zoom) / 2;
  if (radius < 3) {
    crosshair(ctx, at, 6);
    return;
  }
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawOverlay(ctx: CanvasRenderingContext2D, input: OverlayInput): void {
  const { state, width, height, hover, phase } = input;
  const { view, doc, interaction } = state;
  ctx.setTransform(input.scale, 0, 0, input.scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  drawPixelGrid(ctx, state, width, height);
  if (state.showGuides && (doc.guides.length || state.draftGuide))
    drawGuides(ctx, state, width, height);

  const selection = state.preview.doc?.selection ?? doc.selection;
  const transforming = interaction?.kind === 'transform';
  if (selection && state.showSelection && !transforming) {
    const path = outlinePath(selection);
    ctx.save();
    ctx.transform(view.zoom, 0, 0, view.zoom, view.x, view.y);
    ctx.lineWidth = 1 / view.zoom;
    ctx.strokeStyle = '#fff';
    ctx.stroke(path);
    ctx.setLineDash([4 / view.zoom, 4 / view.zoom]);
    ctx.lineDashOffset = -phase / view.zoom;
    ctx.strokeStyle = '#000';
    ctx.stroke(path);
    ctx.restore();
  }

  if (interaction) drawInteraction(ctx, view, interaction, input);
  else if (state.tool === 'move' && state.settings.move.showTransform) {
    const box = layerBox(state);
    if (box) drawQuad(ctx, view, box);
  }

  if (state.tool === 'clone' && state.cloneSource) {
    crosshair(ctx, toScreen(view, state.cloneSource), 8);
  }
  if (hover) drawBrush(ctx, state, hover);
}
