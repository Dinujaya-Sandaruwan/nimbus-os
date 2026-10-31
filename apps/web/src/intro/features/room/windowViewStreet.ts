import type { Texture } from 'three';

import { createRng } from '@/intro/shared/textures/noise';

import {
  alpha,
  type LayerCanvas,
  layerCanvas,
  layerTextures,
  mixColor,
  pick,
  shade,
  solid,
  solidRect,
  turnRect,
} from './windowViewPaint';

/**
 * The row of flats across the street, in metres: how far beyond the window
 * wall the layer stands, its size, and the height of its bottom edge. It is
 * painted smaller than life and nearer than life, which looks the same from
 * the room but keeps the parallax lively.
 */
export const STREET = { distance: 12, width: 28, height: 14, bottom: -6 } as const;

const SIZE: [number, number] = [2048, 1024];
const SCALE = SIZE[0] / STREET.width;
const TOP = STREET.bottom + STREET.height;
/** Street level, about four floors below the room. */
const GROUND = -3.6;

const toY = (worldY: number) => (TOP - worldY) * SCALE;
const units = (metres: number) => metres * SCALE;

type Style = 'brick' | 'render' | 'stone' | 'panel';

interface StyleLook {
  walls: readonly string[];
  frame: string;
  trim: string;
  floor: number;
  pitch: number;
  window: [number, number];
}

const STYLES: Record<Style, StyleLook> = {
  brick: {
    walls: ['#7d4a3a', '#8b5d48', '#6e4236', '#94684f', '#7a5545'],
    frame: '#e6e1d6',
    trim: '#c9c0ad',
    floor: 0.95,
    pitch: 0.78,
    window: [0.38, 0.56],
  },
  render: {
    walls: ['#d9d1c1', '#cbc5b9', '#e3dccd', '#bdb7ab', '#d6c7b0'],
    frame: '#3b3e44',
    trim: '#efebe2',
    floor: 0.9,
    pitch: 0.85,
    window: [0.5, 0.55],
  },
  stone: {
    walls: ['#bfb29b', '#cbbfa7', '#b3a68f'],
    frame: '#ece8de',
    trim: '#d8cdb6',
    floor: 1.05,
    pitch: 0.82,
    window: [0.38, 0.66],
  },
  panel: {
    walls: ['#a3a39e', '#959893', '#aaa69c'],
    frame: '#8d9196',
    trim: '#b9b8b2',
    floor: 0.85,
    pitch: 0.7,
    window: [0.5, 0.45],
  },
};

/** Room light colours: mostly warm bulbs, some soft white, the odd cool LED. */
const BULBS = ['#ffd6a0', '#ffd6a0', '#ffc888', '#ffbf7a', '#fff0dc', '#ffe6c4', '#e4ebff'];
const FABRICS = [
  '#8a3a32',
  '#c9b79a',
  '#3e5a74',
  '#b88a4a',
  '#5e6b4a',
  '#e8e0d0',
  '#6b4a6a',
  '#d0c4b0',
];

interface Room {
  turn: number;
  bulb: string;
  level: number;
}

/**
 * One window: the reveal, sill and frame, the glass catching the sky by day,
 * and what is behind it (curtains, a blind, nets or a bare room) both by day
 * and lit at night.
 */
function paintWindow(
  layer: LayerCanvas,
  look: StyleLook,
  wall: string,
  x: number,
  y: number,
  w: number,
  h: number,
  room: Room,
  rng: () => number,
): void {
  const { albedo, light } = layer;
  // Reveal: the opening is set into the wall, shadowed at the top and left.
  albedo.fillStyle = shade(wall, 0.55);
  albedo.fillRect(x - 1, y - 1, w + 2, h + 2);
  // Sill and head.
  albedo.fillStyle = look.trim;
  albedo.fillRect(x - 3, y + h + 1, w + 6, 3);
  albedo.fillStyle = shade(wall, 0.5);
  albedo.fillRect(x - 3, y + h + 4, w + 6, 1);

  const gx = x + 2;
  const gy = y + 2;
  const gw = w - 3;
  const gh = h - 3;

  // Glass by day: the sky reflected, brighter up top, with a soft diagonal sheen.
  const glass = albedo.createLinearGradient(0, gy, 0, gy + gh);
  const tone = 0.85 + rng() * 0.3;
  glass.addColorStop(0, shade('#7d8ea2', tone));
  glass.addColorStop(0.55, shade('#4d5868', tone));
  glass.addColorStop(1, shade('#2c323c', tone));
  albedo.fillStyle = glass;
  albedo.fillRect(gx, gy, gw, gh);

  // By night: the room's light, brightest under the ceiling.
  const bulb = room.bulb;
  const lit = light.createLinearGradient(0, gy, 0, gy + gh);
  lit.addColorStop(0, shade(bulb, room.level));
  lit.addColorStop(0.6, shade(bulb, room.level * 0.75));
  lit.addColorStop(1, shade(bulb, room.level * 0.45));
  light.fillStyle = lit;
  light.fillRect(gx, gy, gw, gh);
  turnRect(layer, room.turn, gx, gy, gw, gh);

  const kind = rng();
  const fabric = pick(FABRICS, rng());
  if (kind < 0.42) {
    // Curtains half drawn, glowing through at night.
    const left = gw * (0.12 + rng() * 0.3);
    const right = gw * (0.1 + rng() * 0.3);
    for (const [cx, cw] of [
      [gx, left],
      [gx + gw - right, right],
    ] as const) {
      albedo.fillStyle = alpha(fabric, 0.72);
      albedo.fillRect(cx, gy, cw, gh);
      light.fillStyle = mixColor(bulb, fabric, 0.55);
      light.globalAlpha = 1;
      light.fillRect(cx, gy, cw, gh);
      light.fillStyle = 'rgba(0, 0, 0, 0.55)';
      light.fillRect(cx, gy, cw, gh);
      // Folds.
      for (let f = cx + 2; f < cx + cw - 1; f += 3) {
        albedo.fillStyle = 'rgba(0, 0, 0, 0.12)';
        albedo.fillRect(f, gy, 1, gh);
        light.fillStyle = 'rgba(0, 0, 0, 0.25)';
        light.fillRect(f, gy, 1, gh);
      }
    }
  } else if (kind < 0.64) {
    // A blind part way down: slats by day, light leaking between them by night.
    const drop = gh * (0.25 + rng() * 0.65);
    const blind = rng() > 0.5 ? '#e4dfd4' : '#c8bfae';
    albedo.fillStyle = shade(blind, 0.8);
    albedo.fillRect(gx, gy, gw, drop);
    light.fillStyle = shade(mixColor(bulb, blind, 0.4), room.level * 0.42);
    light.fillRect(gx, gy, gw, drop);
    for (let s = gy + 1; s < gy + drop; s += 3) {
      albedo.fillStyle = 'rgba(0, 0, 0, 0.18)';
      albedo.fillRect(gx, s, gw, 1);
      light.fillStyle = 'rgba(0, 0, 0, 0.5)';
      light.fillRect(gx, s, gw, 1);
    }
  } else if (kind < 0.78) {
    // Net curtains: milky by day, an even soft glow at night.
    albedo.fillStyle = 'rgba(225, 222, 214, 0.45)';
    albedo.fillRect(gx, gy, gw, gh);
    light.fillStyle = 'rgba(255, 246, 230, 0.18)';
    light.fillRect(gx, gy, gw, gh);
  } else {
    // A bare window: a lampshade or a shelf in the room behind.
    if (rng() > 0.5) {
      const lx = gx + gw * (0.25 + rng() * 0.5);
      const glow = light.createRadialGradient(lx, gy + gh * 0.3, 0, lx, gy + gh * 0.3, gw * 0.5);
      glow.addColorStop(0, shade(bulb, room.level * 1.15));
      glow.addColorStop(1, alpha(bulb, 0));
      light.fillStyle = glow;
      light.fillRect(gx, gy, gw, gh);
    }
    light.fillStyle = 'rgba(0, 0, 0, 0.6)';
    light.fillRect(gx + gw * rng() * 0.4, gy + gh * 0.66, gw * (0.3 + rng() * 0.4), gh * 0.34);
  }

  // Frame and glazing bars, solid in both maps.
  albedo.fillStyle = look.frame;
  light.fillStyle = '#000000';
  const bars: [number, number, number, number][] = [
    [x, y, w, 2],
    [x, y + h - 2, w, 2],
    [x, y, 2, h],
    [x + w - 2, y, 2, h],
  ];
  if (w > h * 0.8) bars.push([x + Math.floor(w / 2) - 1, y, 2, h]);
  else bars.push([x, y + Math.floor(h * 0.45), w, 2]);
  for (const [bx, by, bw, bh] of bars) {
    albedo.fillRect(bx, by, bw, bh);
    light.fillRect(bx, by, bw, bh);
  }
}

/** Brick courses, render stains or panel joints over a facade. */
function texture(
  layer: LayerCanvas,
  style: Style,
  wall: string,
  x: number,
  top: number,
  w: number,
  rng: () => number,
): void {
  const { albedo } = layer;
  const bottom = layer.height;
  if (style === 'brick') {
    for (let i = 0; i < (w * (bottom - top)) / 30; i++) {
      albedo.fillStyle = rng() > 0.5 ? 'rgba(0, 0, 0, 0.07)' : 'rgba(255, 230, 210, 0.06)';
      albedo.fillRect(x + rng() * w, top + rng() * (bottom - top), 3, 1);
    }
    albedo.fillStyle = 'rgba(0, 0, 0, 0.06)';
    for (let y = top + 2; y < bottom; y += 3) albedo.fillRect(x, y, w, 1);
  } else if (style === 'render') {
    // Rain streaks running down from the parapet and sills.
    for (let i = 0; i < w / 6; i++) {
      const sx = x + rng() * w;
      const streak = albedo.createLinearGradient(0, top, 0, top + 60 + rng() * 200);
      streak.addColorStop(0, 'rgba(60, 55, 50, 0.1)');
      streak.addColorStop(1, 'rgba(60, 55, 50, 0)');
      albedo.fillStyle = streak;
      albedo.fillRect(sx, top, 1 + rng() * 3, 260);
    }
  } else if (style === 'panel') {
    albedo.fillStyle = shade(wall, 0.82);
    for (let px = x; px < x + w; px += units(1.4)) albedo.fillRect(px, top, 1, bottom - top);
  }
  // Grime gathers lower down and the walls darken towards the street.
  const grime = albedo.createLinearGradient(0, top, 0, bottom);
  grime.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grime.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
  albedo.fillStyle = grime;
  albedo.fillRect(x, top, w, bottom - top);
}

/** Chimneys, plant rooms, aerials and railings along a roof. */
function roofline(
  layer: LayerCanvas,
  style: Style,
  wall: string,
  x: number,
  top: number,
  w: number,
  rng: () => number,
): void {
  if (style === 'brick' || style === 'stone') {
    const stacks = 1 + Math.floor(rng() * 2.5);
    for (let i = 0; i < stacks; i++) {
      const cw = 12 + rng() * 14;
      const ch = 14 + rng() * 18;
      const cx = x + 6 + rng() * (w - cw - 12);
      solidRect(layer, shade(wall, 0.85), cx, top - ch, cw, ch);
      solidRect(layer, shade('#c9c0ad', 0.9), cx - 1, top - ch, cw + 2, 3);
      for (let p = cx + 2; p < cx + cw - 3; p += 5) {
        solidRect(layer, '#8a5a40', p, top - ch - 5, 3, 5);
      }
    }
    if (rng() > 0.6) {
      // A television aerial.
      const ax = x + rng() * w;
      const ah = 20 + rng() * 20;
      solidRect(layer, '#55585c', ax, top - ah, 1, ah);
      for (let bar = 0; bar < 3; bar++)
        solidRect(layer, '#55585c', ax - 5 + bar, top - ah + bar * 4, 11 - bar * 2, 1);
    }
  } else {
    if (rng() > 0.35) {
      // Lift and stair housing.
      const bw = 34 + rng() * 40;
      const bh = 18 + rng() * 14;
      const bx = x + rng() * (w - bw);
      solidRect(layer, shade(wall, 0.9), bx, top - bh, bw, bh);
      solidRect(layer, shade(wall, 0.7), bx, top - bh, bw, 2);
    }
    for (let i = 0; i < 2 + rng() * 3; i++) {
      // Air-conditioning units.
      const ux = x + rng() * (w - 12);
      solidRect(layer, '#9a9c9c', ux, top - 7, 11, 7);
      solidRect(layer, '#6a6c6e', ux + 2, top - 6, 5, 5);
    }
    if (rng() > 0.5) {
      // Railing along the roof edge.
      solidRect(layer, '#5a5d60', x, top - 9, w, 1);
      for (let px = x + 2; px < x + w; px += 9) solidRect(layer, '#5a5d60', px, top - 9, 1, 9);
    }
    if (rng() > 0.6) {
      // A satellite dish.
      const dx = x + rng() * w;
      solid(layer, '#c9cacb', (ctx) => {
        ctx.beginPath();
        ctx.ellipse(dx, top - 9, 5, 6, -0.4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
}

function building(layer: LayerCanvas, x: number, w: number, roof: number, rng: () => number): void {
  const style = pick<Style>(['brick', 'brick', 'render', 'render', 'stone', 'panel'], rng());
  const look = STYLES[style];
  const wall = pick(look.walls, rng());
  const top = toY(roof);
  const bottom = layer.height;

  // Wall, slightly lighter on the left where the sky reaches it.
  const body = layer.albedo.createLinearGradient(x, 0, x + w, 0);
  body.addColorStop(0, shade(wall, 1.04));
  body.addColorStop(1, shade(wall, 0.92));
  solidRect(layer, body, x, top, w, bottom - top);
  texture(layer, style, wall, x, top, w, rng);
  // A dark joint where it meets its neighbour.
  layer.albedo.fillStyle = 'rgba(0, 0, 0, 0.25)';
  layer.albedo.fillRect(x, top, 2, bottom - top);

  // Parapet or cornice, with its shadow on the wall below.
  const cornice = style === 'stone' ? 8 : 5;
  solidRect(layer, style === 'brick' ? look.trim : shade(wall, 1.08), x - 1, top, w + 2, cornice);
  layer.albedo.fillStyle = 'rgba(0, 0, 0, 0.28)';
  layer.albedo.fillRect(x, top + cornice, w, 4);
  roofline(layer, style, wall, x, top, w, rng);

  // Floors of windows down to the shops at street level.
  const floor = units(look.floor);
  const pitch = units(look.pitch);
  const [ww, wh] = [Math.round(units(look.window[0])), Math.round(units(look.window[1]))];
  const cols = Math.max(1, Math.floor((w - 10) / pitch));
  const start = x + (w - cols * pitch) / 2 + (pitch - ww) / 2;
  const shopTop = toY(GROUND + 1.1);
  const balconies = style === 'render' && rng() > 0.4;
  const stairs = style !== 'stone' && cols > 3 && rng() > 0.4 ? Math.floor(rng() * cols) : -1;

  let rowTop = top + cornice + units(0.28);
  while (rowTop + wh < shopTop - 4) {
    let flat: Room | null = null;
    let left = 0;
    for (let col = 0; col < cols; col++) {
      const wx = Math.round(start + col * pitch);
      const wy = Math.round(rowTop);
      if (col === stairs) {
        // The stairwell: narrow windows half a floor down, its light left on all night.
        const sy = Math.round(wy + floor * 0.35);
        paintWindow(
          layer,
          look,
          wall,
          wx + ww * 0.25,
          sy,
          Math.round(ww * 0.5),
          Math.round(wh * 0.75),
          { turn: 0.02, bulb: '#e8eef8', level: 0.55 },
          rng,
        );
        continue;
      }
      if (!flat || left <= 0) {
        flat = { turn: rng(), bulb: pick(BULBS, rng()), level: 0.65 + rng() * 0.35 };
        left = 2 + Math.floor(rng() * 3);
      }
      left -= 1;
      // Rooms in one flat light up together, give or take.
      const room = {
        ...flat,
        turn: flat.turn + (rng() - 0.5) * 0.12,
        level: flat.level * (0.8 + rng() * 0.3),
      };
      const tall = balconies ? Math.round(wh * 1.25) : wh;
      paintWindow(layer, look, wall, wx, wy, ww, tall, room, rng);
      if (style === 'brick' || style === 'stone') {
        // Stone lintel.
        layer.albedo.fillStyle = look.trim;
        layer.albedo.fillRect(wx - 3, wy - 5, ww + 6, 4);
      }
      if (balconies) {
        const by = wy + tall + 1;
        solidRect(layer, shade(wall, 1.1), wx - 6, by, ww + 12, 3);
        layer.albedo.fillStyle = 'rgba(0, 0, 0, 0.25)';
        layer.albedo.fillRect(wx - 6, by + 3, ww + 12, 3);
        // Glass balustrade, catching the sky.
        layer.albedo.fillStyle = 'rgba(150, 165, 180, 0.35)';
        layer.albedo.fillRect(wx - 6, by - 12, ww + 12, 12);
        layer.albedo.fillStyle = '#4a4d52';
        layer.albedo.fillRect(wx - 6, by - 13, ww + 12, 1);
        layer.light.fillStyle = 'rgba(0, 0, 0, 0.35)';
        layer.light.fillRect(wx - 6, by - 12, ww + 12, 12);
      }
    }
    if (style === 'stone') {
      // String course between floors.
      layer.albedo.fillStyle = shade(look.trim, 0.95);
      layer.albedo.fillRect(x, rowTop + wh + 10, w, 3);
    }
    rowTop += floor;
  }

  // Shops at street level: wide windows and a fascia, lit through the evening.
  const shopBottom = toY(GROUND);
  solidRect(layer, '#2f2f33', x + 2, shopTop, w - 4, 7);
  const sx = x + 8;
  const sw = w - 16;
  const sy = shopTop + 9;
  const sh = shopBottom - sy;
  layer.albedo.fillStyle = '#2a3038';
  layer.albedo.fillRect(sx, sy, sw, sh);
  layer.light.fillStyle = shade(pick(['#ffe2b8', '#fff1dc', '#ffd29a'], rng()), 0.7);
  layer.light.fillRect(sx, sy, sw, sh);
  turnRect(layer, 0.05 + rng() * 0.2, sx, sy, sw, sh);
}

/** Roof heights, in metres, kept low where the setting sun and the moon sit. */
function roofAt(centre: number, rng: () => number): number {
  const u = centre / SIZE[0];
  let roof = 0.7 + rng() * 1.3;
  if (rng() > 0.82) roof += 1.1;
  if (u > 0.4 && u < 0.5) roof = Math.min(roof, 1.4);
  return roof;
}

/** The flats across the street: their colours by day and their lit windows by night. */
export function streetTextures(): { albedo: Texture; lights: Texture } {
  const layer = layerCanvas(...SIZE, '#3a3a3e');
  const rng = createRng(91);
  let x = -20;
  while (x < SIZE[0]) {
    const w = units(2.2 + rng() * 2.8);
    building(layer, Math.round(x), Math.round(w), roofAt(x + w / 2, rng), rng);
    // Mostly a continuous terrace, with the odd alley between blocks.
    x += w + (rng() > 0.82 ? units(0.2 + rng() * 0.4) : 0);
  }
  return layerTextures(layer);
}
