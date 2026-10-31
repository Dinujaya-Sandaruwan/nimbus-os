import { Color, SRGBColorSpace, type Texture } from 'three';

import { createCanvas } from '@/intro/shared/textures/canvas';

import { packTexture } from './windowViewKeys';

/**
 * The four canvases one view layer is painted on: its colours in flat
 * daylight, where it is solid, the light from its windows at night, and when
 * each window's light comes on (0 first, 1 never).
 */
export interface LayerCanvas {
  width: number;
  height: number;
  albedo: CanvasRenderingContext2D;
  cover: CanvasRenderingContext2D;
  light: CanvasRenderingContext2D;
  turn: CanvasRenderingContext2D;
}

export function layerCanvas(width: number, height: number, background: string): LayerCanvas {
  const make = (fill: string) => {
    const { ctx } = createCanvas(width, height);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    return ctx;
  };
  return {
    width,
    height,
    // Behind the cut-out, the colour the edges blend into.
    albedo: make(background),
    cover: make('#000000'),
    light: make('#000000'),
    turn: make('#ffffff'),
  };
}

/** Paints the same solid shape on the colour and the cover canvases. */
export function solid(
  layer: LayerCanvas,
  fill: string | CanvasGradient,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  layer.albedo.fillStyle = fill;
  draw(layer.albedo);
  layer.cover.fillStyle = '#ffffff';
  draw(layer.cover);
}

export function solidRect(
  layer: LayerCanvas,
  fill: string | CanvasGradient,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  solid(layer, fill, (ctx) => ctx.fillRect(x, y, w, h));
}

/** Marks a lit area's turn to switch on, 0 (first) to 1 (never). */
export function turnRect(
  layer: LayerCanvas,
  turn: number,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const v = Math.round(Math.max(0, Math.min(1, turn)) * 255);
  layer.turn.fillStyle = `rgb(${v}, ${v}, ${v})`;
  layer.turn.fillRect(x, y, w, h);
}

export function layerTextures(layer: LayerCanvas): { albedo: Texture; lights: Texture } {
  return {
    albedo: packTexture(layer.albedo.canvas, layer.cover.canvas),
    lights: packTexture(layer.light.canvas, layer.turn.canvas),
  };
}

/** A hex colour's sRGB channels, 0 to 255. */
function channels(hex: string): [number, number, number] {
  const out = new Color(hex).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  return [out.r * 255, out.g * 255, out.b * 255];
}

function css([r, g, b]: [number, number, number], a = 1): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return a >= 1 ? `rgb(${c(r)}, ${c(g)}, ${c(b)})` : `rgba(${c(r)}, ${c(g)}, ${c(b)}, ${a})`;
}

/** A hex colour scaled brighter or darker, as a CSS rgb() string. */
export function shade(hex: string, factor: number): string {
  const [r, g, b] = channels(hex);
  return css([r * factor, g * factor, b * factor]);
}

/** The same colour with an alpha, as a CSS rgba() string. */
export function alpha(hex: string, a: number): string {
  return css(channels(hex), a);
}

/** Mixes two hex colours, as a CSS rgb() string. */
export function mixColor(a: string, b: string, t: number): string {
  const [r0, g0, b0] = channels(a);
  const [r1, g1, b1] = channels(b);
  return css([r0 + (r1 - r0) * t, g0 + (g1 - g0) * t, b0 + (b1 - b0) * t]);
}

export function pick<T>(items: readonly T[], r: number): T {
  const item = items[Math.min(items.length - 1, Math.floor(r * items.length))];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}
