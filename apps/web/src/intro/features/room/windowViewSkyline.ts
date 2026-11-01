import type { Texture } from 'three';

import { createRng } from '@/intro/shared/textures/noise';

import {
  layerCanvas,
  layerTextures,
  pick,
  shade,
  solid,
  solidRect,
  turnRect,
} from './windowViewPaint';

/** The far skyline: offices and towers some way off, in metres, as for STREET. */
export const SKYLINE = { distance: 20, width: 44, height: 11, bottom: -3 } as const;

const SIZE: [number, number] = [2048, 512];
const SCALE = SIZE[0] / SKYLINE.width;
const TOP = SKYLINE.bottom + SKYLINE.height;

const toY = (worldY: number) => (TOP - worldY) * SCALE;
const units = (metres: number) => metres * SCALE;

const WALLS = ['#8c9096', '#9a978f', '#7d838c', '#a3a199', '#8a8478', '#6f767f'];
const OFFICE_LIGHT = ['#e8eef6', '#f4f1e8', '#dfe7f2'];
const HOME_LIGHT = ['#ffd6a0', '#ffc888', '#fff0dc'];

/** Roof heights in metres, kept low where the sun sets so it can sink behind them. */
function roofAt(u: number, rng: () => number): number {
  let roof = 1.9 + rng() * 1.7;
  if (rng() > 0.8) roof += 1.4 + rng() * 1.2;
  if (u > 0.42 && u < 0.47) roof = Math.min(roof, 2.6);
  return roof;
}

/** A block of flats or offices: a plain mass with a grid of tiny windows. */
function block(
  layer: ReturnType<typeof layerCanvas>,
  x: number,
  w: number,
  roof: number,
  rng: () => number,
): void {
  const top = toY(roof);
  const wall = pick(WALLS, rng());
  const body = layer.albedo.createLinearGradient(x, 0, x + w, 0);
  body.addColorStop(0, shade(wall, 1.05));
  body.addColorStop(1, shade(wall, 0.88));
  solidRect(layer, body, x, top, w, layer.height - top);

  const office = rng() > 0.55;
  const floor = office ? 5 : 6;
  const lights = office ? OFFICE_LIGHT : HOME_LIGHT;
  // Some blocks are busier than others, so the lights cluster.
  const busy = rng() * 0.35;
  if (office) {
    // Ribbon glazing, floor after floor. A lit stretch is a row of panes,
    // each a little brighter or dimmer behind its blinds, and kept dim: far
    // off and through the haze, bright unbroken bands read as white dashes
    // scratched on the glass rather than offices.
    for (let y = top + 4; y < layer.height; y += floor) {
      layer.albedo.fillStyle = shade('#56606c', 0.9 + rng() * 0.2);
      layer.albedo.fillRect(x + 2, y, w - 4, 3);
      let seg = x + 2;
      while (seg < x + w - 3) {
        const len = Math.min(x + w - 2 - seg, 6 + rng() * 30);
        const tint = pick(lights, rng());
        const level = 0.26 + rng() * 0.16;
        for (let pane = seg; pane < seg + len; pane += 4) {
          // Varied by position, not the shared random stream, so the
          // skyline's blocks and roofs stay where they were.
          const vary = Math.abs(Math.sin(pane * 12.9898 + y * 78.233) * 43758.5453) % 1;
          layer.light.fillStyle = shade(tint, level * (0.75 + vary * 0.5));
          layer.light.fillRect(pane, y, Math.min(4, seg + len - pane), 3);
        }
        turnRect(layer, busy + rng() * 1.2, seg, y, len, 3);
        seg += len + 1;
      }
    }
  } else {
    for (let y = top + 4; y < layer.height; y += floor) {
      for (let wx = x + 3; wx < x + w - 4; wx += 5) {
        layer.albedo.fillStyle = shade('#4a525c', 0.85 + rng() * 0.3);
        layer.albedo.fillRect(wx, y, 3, 3);
        layer.light.fillStyle = shade(pick(lights, rng()), 0.55 + rng() * 0.4);
        layer.light.fillRect(wx, y, 3, 3);
        turnRect(layer, busy + rng() * 1.1, wx, y, 3, 3);
      }
    }
  }
  // Parapet and roof plant.
  solidRect(layer, shade(wall, 1.12), x, top, w, 2);
  if (rng() > 0.4) {
    const pw = 8 + rng() * Math.min(30, w * 0.4);
    const ph = 4 + rng() * 7;
    solidRect(layer, shade(wall, 0.8), x + rng() * (w - pw), top - ph, pw, ph);
  }
  if (rng() > 0.7) {
    const mx = x + rng() * w;
    const mh = 10 + rng() * 22;
    solidRect(layer, '#5d6066', mx, top - mh, 1, mh);
    if (roof > 4.5) {
      // Aircraft warning lamp: small and dim.
      layer.light.fillStyle = '#a03a2c';
      layer.light.fillRect(mx - 1, top - mh - 1, 3, 2);
      turnRect(layer, 0, mx - 1, top - mh - 1, 3, 2);
      solidRect(layer, '#5d6066', mx - 1, top - mh - 1, 3, 2);
    }
  }
}

/** A church spire and a tower crane, so the skyline is not all boxes. */
function landmarks(layer: ReturnType<typeof layerCanvas>, rng: () => number): void {
  const sx = SIZE[0] * 0.33;
  const base = toY(3.4);
  const tip = toY(6.2);
  solidRect(layer, '#8a867c', sx - 9, base, 18, layer.height - base);
  solid(layer, '#7a766d', (ctx) => {
    ctx.beginPath();
    ctx.moveTo(sx - 8, base);
    ctx.lineTo(sx, tip);
    ctx.lineTo(sx + 8, base);
    ctx.fill();
  });
  // Belfry openings.
  layer.albedo.fillStyle = '#3e3f42';
  layer.albedo.fillRect(sx - 5, base + 6, 3, 8);
  layer.albedo.fillRect(sx + 2, base + 6, 3, 8);

  const cx = SIZE[0] * 0.62;
  const mastTop = toY(6.6);
  const mastBottom = toY(1);
  const crane = '#7c7a72';
  for (const side of [-2, 2]) solidRect(layer, crane, cx + side, mastTop, 1, mastBottom - mastTop);
  for (let y = mastTop; y < mastBottom; y += 5) solidRect(layer, crane, cx - 2, y, 5, 1);
  // Jib and counter-jib, with a hook line.
  solidRect(layer, crane, cx - 120, mastTop + 2, 160, 2);
  solidRect(layer, crane, cx - 2, mastTop - 6, 5, 6);
  solidRect(layer, '#4a4a48', cx + 22, mastTop + 2, 14, 6);
  const hook = cx - 70 - rng() * 30;
  solidRect(layer, '#5a5a58', hook, mastTop + 4, 1, 40);
}

/** The far skyline's colours by day and its scattered lights by night. */
export function skylineTextures(): { albedo: Texture; lights: Texture } {
  const layer = layerCanvas(...SIZE, '#7d838c');
  const rng = createRng(131);
  landmarks(layer, rng);
  let x = -10;
  while (x < SIZE[0]) {
    const w = units(0.9 + rng() * 2.2);
    block(layer, Math.round(x), Math.round(w), roofAt((x + w / 2) / SIZE[0], rng), rng);
    x += w + (rng() > 0.5 ? units(rng() * 0.6) : 0);
  }
  return layerTextures(layer);
}
