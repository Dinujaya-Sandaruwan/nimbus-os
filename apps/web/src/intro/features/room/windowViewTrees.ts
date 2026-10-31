import type { Texture } from 'three';

import { createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

import {
  type LayerCanvas,
  layerCanvas,
  layerTextures,
  mixColor,
  pick,
  solid,
  turnRect,
} from './windowViewPaint';

/** Street trees just below the window, in metres, as for STREET. */
export const TREES = { distance: 4.5, width: 14, height: 7, bottom: -4.5 } as const;

const SIZE: [number, number] = [2048, 1024];
const SCALE = SIZE[0] / TREES.width;
const TOP = TREES.bottom + TREES.height;

const toX = (u: number) => u * SIZE[0];
const toY = (worldY: number) => (TOP - worldY) * SCALE;

/** Leaf colours from the shaded inside of a crown to its sunlit top. */
const SHADE = ['#24301f', '#2c3a24', '#26331f'];
const MID = ['#46592f', '#4f6233', '#3f5530', '#56663a'];
const SUNLIT = ['#7d8f4a', '#8a9a52', '#6f8a44', '#98a45e'];
const BARK = '#3b3630';

/** The lamp under the trees: where it is and how far its light reaches. */
const LAMP = { u: 0.55, y: -0.15, reach: 190, color: '#ffcf96' };

interface Clump {
  x: number;
  y: number;
  r: number;
}

/** A trunk and a few limbs reaching up into the crown. */
function trunk(layer: LayerCanvas, x: number, crownY: number, rng: () => number): void {
  const base = layer.height;
  solid(layer, BARK, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(x - 9, base);
    ctx.quadraticCurveTo(x - 6 + rng() * 6, (base + crownY) / 2, x - 3, crownY + 40);
    ctx.lineTo(x + 3, crownY + 40);
    ctx.quadraticCurveTo(x + 6 + rng() * 6, (base + crownY) / 2, x + 9, base);
    ctx.fill();
  });
  for (let i = 0; i < 5; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const startY = crownY + 50 + rng() * 60;
    const endX = x + side * (40 + rng() * 90);
    const endY = crownY - 20 + rng() * 60;
    solid(layer, BARK, (ctx) => {
      ctx.lineWidth = 2 + rng() * 3;
      ctx.strokeStyle = BARK;
      ctx.beginPath();
      ctx.moveTo(x, startY);
      ctx.quadraticCurveTo(x + side * 20, (startY + endY) / 2, endX, endY);
      ctx.stroke();
    });
  }
}

/** How brightly the street lamp lights a point of the canopy from below, 0 to 1. */
function lampLight(x: number, y: number): number {
  const dx = x - toX(LAMP.u);
  const dy = y - toY(LAMP.y);
  // Only what is above the lamp catches its light.
  if (dy > 20) return 0;
  return Math.exp(-(dx * dx + dy * dy) / (LAMP.reach * LAMP.reach));
}

/**
 * A crown of leaves: thousands of small dabs scattered through overlapping
 * clumps, lit from above, darker and sparser inside and underneath, with
 * holes where the sky shows through.
 */
function crown(layer: LayerCanvas, clumps: Clump[], rng: () => number): void {
  for (const clump of clumps) {
    // A dense shaded core, then small leaves over it, thicker on the lit top.
    solid(layer, pick(SHADE, rng()), (ctx) => {
      ctx.beginPath();
      ctx.ellipse(clump.x, clump.y, clump.r * 0.95, clump.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    const count = Math.round((clump.r * clump.r) / 4);
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      // Denser towards the middle, ragged at the edge.
      const d = Math.sqrt(rng()) * clump.r * (0.85 + rng() * 0.3);
      const x = clump.x + Math.cos(a) * d * 1.15;
      const y = clump.y + Math.sin(a) * d * 0.85;
      // Light from above: the top of each clump in sun, its underside in shade.
      const up = (clump.y - y) / clump.r;
      const light = Math.min(1, Math.max(0, 0.45 + up * 0.55 + (rng() - 0.5) * 0.5));
      const color =
        light > 0.6
          ? mixColor(
              MID[i % MID.length] ?? '#4f6233',
              SUNLIT[i % SUNLIT.length] ?? '#8a9a52',
              (light - 0.6) / 0.4,
            )
          : mixColor(
              SHADE[i % SHADE.length] ?? '#2c3a24',
              MID[i % MID.length] ?? '#4f6233',
              light / 0.6,
            );
      const rx = 1.3 + rng() * 1.6;
      const ry = rx * (0.5 + rng() * 0.3);
      const tilt = rng() * Math.PI;
      solid(layer, color, (ctx) => {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
        ctx.fill();
      });
      const glow = lampLight(x, y);
      if (glow > 0.03) {
        layer.light.fillStyle = mixColor('#000000', LAMP.color, glow * (0.2 + (1 - light) * 0.3));
        layer.light.beginPath();
        layer.light.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
        layer.light.fill();
        turnRect(layer, 0.02, x - rx, y - rx, rx * 2, rx * 2);
      }
    }
  }
}

/** One street tree: a crown of several clumps on a trunk, its top at `top` metres. */
function tree(layer: LayerCanvas, u: number, top: number, spread: number, rng: () => number): void {
  const cx = toX(u);
  const topY = toY(top);
  const radius = 60 + spread * 60;
  const clumps: Clump[] = [];
  const n = 6 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.6;
    const r = radius * (0.45 + rng() * 0.35);
    clumps.push({
      x: cx + Math.cos(a) * radius * 0.9 * (0.6 + rng() * 0.5),
      y: topY + radius + Math.sin(a) * radius * 0.6 + r * 0.2,
      r,
    });
  }
  clumps.push({ x: cx, y: topY + radius * 0.9, r: radius * 0.7 });
  trunk(layer, cx + (rng() - 0.5) * 20, topY + radius * 1.2, rng);
  crown(layer, clumps, rng);
}

/** A lamp post with a lantern, mostly hidden in the leaves. */
function lampPost(layer: LayerCanvas): void {
  const x = toX(LAMP.u);
  const y = toY(LAMP.y);
  solid(layer, '#2a2c2e', (ctx) => {
    ctx.fillRect(x - 2, y + 6, 4, layer.height - y);
    ctx.fillRect(x - 7, y - 4, 14, 10);
  });
  layer.light.fillStyle = mixColor('#000000', LAMP.color, 0.9);
  layer.light.fillRect(x - 6, y + 2, 12, 4);
  turnRect(layer, 0.02, x - 6, y + 2, 12, 4);
}

/**
 * A soft wash of lamplight over the leaves above the lamp, cut to the
 * canopy's shape, so the lit underside reads as one glow rather than specks.
 */
function lampWash(layer: LayerCanvas): void {
  const x = toX(LAMP.u);
  const y = toY(LAMP.y);
  const reach = LAMP.reach * 1.1;
  const { canvas, ctx } = createCanvas(layer.width, layer.height);
  // Opaque black first: multiplying onto transparency would copy the cover.
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, layer.width, layer.height);
  const wash = ctx.createRadialGradient(x, y, 0, x, y, reach);
  wash.addColorStop(0, mixColor('#000000', LAMP.color, 0.3));
  wash.addColorStop(0.5, mixColor('#000000', LAMP.color, 0.1));
  wash.addColorStop(1, '#000000');
  ctx.fillStyle = wash;
  // Only what is above the lamp catches its light.
  ctx.fillRect(x - reach, y - reach, reach * 2, reach + 20);
  // Keep it to the leaves: multiply by the cover, then add to the light map.
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(layer.cover.canvas, 0, 0);
  layer.light.globalCompositeOperation = 'lighter';
  layer.light.drawImage(canvas, 0, 0);
  layer.light.globalCompositeOperation = 'source-over';
  turnRect(layer, 0.02, x - reach, y - reach, reach * 2, reach + 20);
}

/** The trees' colours in flat light, and the lamp's light on them at night. */
export function treeTextures(): { albedo: Texture; lights: Texture } {
  const layer = layerCanvas(...SIZE, '#3f5530');
  const rng = createRng(57);
  lampPost(layer);
  // Wide gaps between crowns let the street show through.
  tree(layer, 0.08, 0.9, 1.2, rng);
  tree(layer, 0.24, 0.6, 0.9, rng);
  tree(layer, 0.39, 1.05, 1.3, rng);
  tree(layer, 0.66, 0.75, 1.1, rng);
  tree(layer, 0.86, 1.0, 1.25, rng);
  lampWash(layer);
  return layerTextures(layer);
}
