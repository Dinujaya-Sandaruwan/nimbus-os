/**
 * Drawing Block Drop: a dark glass well in a bezel, the side panels for
 * the held and coming pieces, and the stack, piece, ghost and effects.
 * Everything that doesn't change is painted once into layers.
 */
import { Layer } from '../engine';
import { COLS, HIDDEN, ROWS, VISIBLE } from './board';
import type { BlockDropGame } from './model';
import { CELLS, PALETTES, cellsOf, type Kind } from './pieces';
import { Sprites } from './sprites';

export const CELL = 28;
export const WELL_X = 160;
export const WELL_Y = 24;
const WELL_W = COLS * CELL;
const WELL_H = VISIBLE * CELL;
export const WIDTH = 600;
export const HEIGHT = 608;

const BASE = '#080b18';
const LABEL_FONT = '800 11px system-ui, sans-serif';
const LABEL = 'rgb(255 255 255 / 0.5)';
const VALUE_FONT = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';

/** Panels beside the well: x, y, width, height. */
const HOLD_BOX = [20, 24, 120, 104] as const;
const LEVEL_BOX = [20, 144, 120, 108] as const;
const KEYS_BOX = [20, 268, 120, 316] as const;
const NEXT_BOX = [460, 24, 120, 372] as const;
const STATS_BOX = [460, 412, 120, 172] as const;

const KEYS: [string, string][] = [
  ['← →', 'Move'],
  ['↑  X', 'Rotate right'],
  ['Z  Q', 'Rotate left'],
  ['↓', 'Soft drop'],
  ['Space', 'Hard drop'],
  ['C  ⇧', 'Hold'],
  ['P', 'Pause'],
];

/** Each piece's extent in its spawn rotation, for centring previews. */
const BOUNDS = Object.fromEntries(
  Object.entries(CELLS).map(([kind, rotations]) => {
    const cells = rotations[0] ?? [];
    const xs = cells.map((c) => c.x);
    const ys = cells.map((c) => c.y);
    return [
      kind,
      {
        x: Math.min(...xs),
        y: Math.min(...ys),
        w: Math.max(...xs) - Math.min(...xs) + 1,
        h: Math.max(...ys) - Math.min(...ys) + 1,
      },
    ];
  }),
) as Record<Kind, { x: number; y: number; w: number; h: number }>;

export class Renderer {
  private readonly blocks = new Sprites(CELL);
  private readonly large = new Sprites(22);
  private readonly small = new Sprites(16);
  private readonly background = new Layer(WIDTH, HEIGHT, paintBackground);
  private readonly glass = new Layer(WELL_W, WELL_H, paintGlass);
  private trailGradient: CanvasGradient | null = null;
  private trailFor: unknown = null;

  draw(ctx: CanvasRenderingContext2D, game: BlockDropGame): void {
    ctx.fillStyle = BASE;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.translate(0, game.bump);
    this.background.draw(ctx);

    ctx.save();
    ctx.beginPath();
    ctx.rect(WELL_X, WELL_Y, WELL_W, WELL_H);
    ctx.clip();
    this.drawStack(ctx, game);
    this.drawTrail(ctx, game);
    this.drawPiece(ctx, game);
    this.drawFlashes(ctx, game);
    ctx.restore();

    this.glass.draw(ctx, WELL_X, WELL_Y);
    game.particles.draw(ctx);
    this.drawPanels(ctx, game);
    game.callouts.draw(ctx);
    game.points.draw(ctx);
    ctx.restore();
  }

  private drawStack(ctx: CanvasRenderingContext2D, game: BlockDropGame): void {
    const greyFrom = ROWS - game.greyRows();
    const k = game.settle;
    const fallen = 1 - k * k;
    for (let row = 0; row < ROWS; row++) {
      const y = WELL_Y + (row - HIDDEN) * CELL - (game.drop[row] ?? 0) * CELL * fallen;
      if (y + CELL <= WELL_Y) continue;
      const variant = row >= greyFrom ? 'grey' : 'settled';
      for (let col = 0; col < COLS; col++) {
        const kind = game.board.get(col, row);
        if (kind) this.blocks.draw(ctx, kind, variant, WELL_X + col * CELL, y);
      }
    }
  }

  private drawTrail(ctx: CanvasRenderingContext2D, game: BlockDropGame): void {
    const trail = game.trail;
    if (!trail) return;
    const top = WELL_Y + (trail.top - HIDDEN) * CELL;
    const bottom = WELL_Y + (trail.bottom - HIDDEN) * CELL;
    if (this.trailFor !== trail) {
      // One gradient per drop, made when it starts.
      this.trailFor = trail;
      const { light } = PALETTES[trail.kind];
      const gradient = ctx.createLinearGradient(0, top, 0, bottom);
      gradient.addColorStop(0, `${light}00`);
      gradient.addColorStop(1, `${light}aa`);
      this.trailGradient = gradient;
    }
    const gradient = this.trailGradient;
    if (!gradient) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - trail.t / 0.3);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gradient;
    const spread = trail.t * 6;
    for (const col of trail.columns) {
      ctx.fillRect(WELL_X + col * CELL + 3 - spread, top, CELL - 6 + spread * 2, bottom - top);
    }
    ctx.restore();
  }

  private drawPiece(ctx: CanvasRenderingContext2D, game: BlockDropGame): void {
    const piece = game.piece;
    if (!piece || game.clearing) return;
    const cells = cellsOf(piece.kind, piece.rotation);
    if (game.showGhost) {
      const landing = game.landingY(piece);
      if (landing !== piece.y) {
        for (const c of cells) {
          this.blocks.draw(ctx, piece.kind, 'ghost', colX(piece.x + c.x), rowY(landing + c.y));
        }
      }
    }
    for (const c of cells) {
      this.blocks.draw(ctx, piece.kind, 'solid', colX(piece.x + c.x), rowY(piece.y + c.y));
    }
    // Brightens as it is about to lock.
    if (game.lockProgress > 0) {
      ctx.fillStyle = `rgb(255 255 255 / ${(game.lockProgress * 0.32).toFixed(3)})`;
      for (const c of cells) {
        ctx.fillRect(colX(piece.x + c.x) + 2, rowY(piece.y + c.y) + 2, CELL - 4, CELL - 4);
      }
    }
  }

  private drawFlashes(ctx: CanvasRenderingContext2D, game: BlockDropGame): void {
    const flash = game.flash;
    if (flash) {
      ctx.fillStyle = `rgb(255 255 255 / ${(0.55 * (1 - flash.t / 0.2)).toFixed(3)})`;
      for (const c of flash.cells) {
        ctx.fillRect(colX(c.x) + 1, rowY(c.y) + 1, CELL - 2, CELL - 2);
      }
    }
    const clearing = game.clearing;
    if (!clearing) return;
    if (!clearing.burst) {
      // The rows pulse white before they go.
      const pulse = 0.55 + 0.45 * Math.sin(clearing.t * 42);
      ctx.fillStyle = `rgb(255 255 255 / ${(0.35 + pulse * 0.5).toFixed(3)})`;
      for (const row of clearing.rows) {
        ctx.fillRect(WELL_X, WELL_Y + (row - HIDDEN) * CELL, WELL_W, CELL);
      }
      return;
    }
    // Then a thin line of light where each was.
    const fade = 1 - game.settle;
    ctx.fillStyle = `rgb(255 255 255 / ${fade.toFixed(3)})`;
    const h = CELL * 0.5 * fade;
    for (const row of clearing.rows) {
      ctx.fillRect(WELL_X, WELL_Y + (row - HIDDEN + 0.5) * CELL - h / 2, WELL_W, h);
    }
  }

  private drawPanels(ctx: CanvasRenderingContext2D, game: BlockDropGame): void {
    const [hx, hy, hw, hh] = HOLD_BOX;
    if (game.hold) {
      this.preview(
        ctx,
        this.large,
        game.hold,
        hx + hw / 2,
        hy + 14 + (hh - 14) / 2,
        game.holdUsed ? 'grey' : 'solid',
      );
    }

    const [nx, ny, nw] = NEXT_BOX;
    game.next.forEach((kind, i) => {
      if (i === 0) this.preview(ctx, this.large, kind, nx + nw / 2, ny + 68, 'solid');
      else this.preview(ctx, this.small, kind, nx + nw / 2, ny + 110 + i * 58, 'solid');
    });

    // Level, and the lines still needed for the next.
    const [lx, ly, lw] = LEVEL_BOX;
    const level = game.level.value;
    const toGo = level * 10 - game.lines.value;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText(String(level), lx + lw / 2, ly + 48);
    const barX = lx + 14;
    const barW = lw - 28;
    const barY = ly + 76;
    ctx.fillStyle = 'rgb(255 255 255 / 0.1)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.roundRect(barX, barY, (barW * (10 - toGo)) / 10, 6, 3);
    ctx.fill();
    ctx.font = LABEL_FONT;
    ctx.fillStyle = LABEL;
    ctx.fillText(`${toGo} ${toGo === 1 ? 'LINE' : 'LINES'} TO GO`, lx + lw / 2, ly + 94);

    // Time, pieces and the chains going.
    const [sx, sy, sw] = STATS_BOX;
    const seconds = Math.floor(game.elapsed);
    const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const rate = game.elapsed > 1 ? (game.pieces / game.elapsed).toFixed(2) : '0.00';
    ctx.textAlign = 'left';
    ctx.font = VALUE_FONT;
    ctx.fillStyle = '#ffffff';
    stat(ctx, sx, sy + 40, sw, 'TIME', time);
    stat(ctx, sx, sy + 82, sw, 'PIECES', String(game.pieces));
    stat(ctx, sx, sy + 124, sw, 'PER SEC', rate);
    ctx.textAlign = 'center';
    ctx.font = LABEL_FONT;
    if (game.backToBack) {
      ctx.fillStyle = '#e2b5ff';
      ctx.fillText('BACK-TO-BACK', sx + sw / 2, sy + 150);
    }
    if (game.combo > 0) {
      ctx.fillStyle = '#ffd27a';
      ctx.fillText(`COMBO ×${game.combo}`, sx + sw / 2, sy + 162);
    }
  }

  /** A piece centred on (cx, cy), in a panel. */
  private preview(
    ctx: CanvasRenderingContext2D,
    sprites: Sprites,
    kind: Kind,
    cx: number,
    cy: number,
    variant: 'solid' | 'grey',
  ): void {
    const s = sprites.size;
    const bounds = BOUNDS[kind];
    const left = cx - (bounds.w * s) / 2 - bounds.x * s;
    const top = cy - (bounds.h * s) / 2 - bounds.y * s;
    for (const c of cellsOf(kind, 0))
      sprites.draw(ctx, kind, variant, left + c.x * s, top + c.y * s);
  }
}

/** Where a well column and row are drawn. */
const colX = (col: number) => WELL_X + col * CELL;
const rowY = (row: number) => WELL_Y + (row - HIDDEN) * CELL;

function stat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  label: string,
  value: string,
): void {
  ctx.font = LABEL_FONT;
  ctx.fillStyle = LABEL;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 14, y - 12);
  ctx.font = VALUE_FONT;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 14, y + 6);
}

// Static art ------------------------------------------------------------------

function panel(
  ctx: CanvasRenderingContext2D,
  [x, y, w, h]: readonly [number, number, number, number],
  label: string,
): void {
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, 'rgb(255 255 255 / 0.075)');
  fill.addColorStop(1, 'rgb(255 255 255 / 0.03)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // A lit top edge.
  ctx.strokeStyle = 'rgb(255 255 255 / 0.18)';
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 0.5);
  ctx.lineTo(x + w - 12, y + 0.5);
  ctx.stroke();
  ctx.font = LABEL_FONT;
  ctx.fillStyle = LABEL;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + 16);
}

function paintBackground(ctx: CanvasRenderingContext2D): void {
  // A deep blue room lit from above, with a faint glow behind the well.
  const room = ctx.createRadialGradient(WIDTH / 2, -80, 40, WIDTH / 2, HEIGHT / 2, HEIGHT);
  room.addColorStop(0, '#26306a');
  room.addColorStop(0.55, '#10152f');
  room.addColorStop(1, BASE);
  ctx.fillStyle = room;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `rgb(200 215 255 / ${(0.04 + random() * 0.22).toFixed(2)})`;
    const size = random() < 0.85 ? 1 : 2;
    ctx.fillRect(random() * WIDTH, random() * HEIGHT, size, size);
  }

  const halo = ctx.createRadialGradient(
    WIDTH / 2,
    HEIGHT / 2,
    WELL_W * 0.3,
    WIDTH / 2,
    HEIGHT / 2,
    WELL_H * 0.75,
  );
  halo.addColorStop(0, 'rgb(90 120 255 / 0.16)');
  halo.addColorStop(1, 'rgb(90 120 255 / 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // The bezel round the well.
  const bezel = ctx.createLinearGradient(0, WELL_Y - 10, 0, WELL_Y + WELL_H + 10);
  bezel.addColorStop(0, '#4a5480');
  bezel.addColorStop(0.5, '#262c48');
  bezel.addColorStop(1, '#161a2e');
  ctx.fillStyle = 'rgb(0 0 0 / 0.45)';
  ctx.beginPath();
  ctx.roundRect(WELL_X - 9, WELL_Y - 5, WELL_W + 18, WELL_H + 18, 12);
  ctx.fill();
  ctx.fillStyle = bezel;
  ctx.beginPath();
  ctx.roundRect(WELL_X - 8, WELL_Y - 8, WELL_W + 16, WELL_H + 16, 11);
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // The glass floor of the well, its columns and grid.
  const well = ctx.createLinearGradient(0, WELL_Y, 0, WELL_Y + WELL_H);
  well.addColorStop(0, '#0b1024');
  well.addColorStop(1, '#131b3a');
  ctx.fillStyle = well;
  ctx.fillRect(WELL_X, WELL_Y, WELL_W, WELL_H);
  for (let col = 0; col < COLS; col += 2) {
    ctx.fillStyle = 'rgb(255 255 255 / 0.018)';
    ctx.fillRect(WELL_X + col * CELL, WELL_Y, CELL, WELL_H);
  }
  ctx.strokeStyle = 'rgb(160 180 255 / 0.07)';
  ctx.beginPath();
  for (let col = 1; col < COLS; col++) {
    ctx.moveTo(WELL_X + col * CELL + 0.5, WELL_Y);
    ctx.lineTo(WELL_X + col * CELL + 0.5, WELL_Y + WELL_H);
  }
  for (let row = 1; row < VISIBLE; row++) {
    ctx.moveTo(WELL_X, WELL_Y + row * CELL + 0.5);
    ctx.lineTo(WELL_X + WELL_W, WELL_Y + row * CELL + 0.5);
  }
  ctx.stroke();
  // Shadow cast by the rim on the inside.
  const rim = ctx.createLinearGradient(0, WELL_Y, 0, WELL_Y + 26);
  rim.addColorStop(0, 'rgb(0 0 0 / 0.55)');
  rim.addColorStop(1, 'rgb(0 0 0 / 0)');
  ctx.fillStyle = rim;
  ctx.fillRect(WELL_X, WELL_Y, WELL_W, 26);

  panel(ctx, HOLD_BOX, 'HOLD');
  panel(ctx, LEVEL_BOX, 'LEVEL');
  panel(ctx, NEXT_BOX, 'NEXT');
  panel(ctx, STATS_BOX, 'STATS');
  panel(ctx, KEYS_BOX, 'KEYS');

  // Divider between the first coming piece and the rest.
  const [nx, ny, nw] = NEXT_BOX;
  ctx.strokeStyle = 'rgb(255 255 255 / 0.08)';
  ctx.beginPath();
  ctx.moveTo(nx + 14, ny + 112.5);
  ctx.lineTo(nx + nw - 14, ny + 112.5);
  ctx.stroke();

  const [kx, ky, kw] = KEYS_BOX;
  KEYS.forEach(([keys, action], i) => {
    const y = ky + 48 + i * 38;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const width = ctx.measureText(keys).width + 14;
    ctx.fillStyle = 'rgb(255 255 255 / 0.1)';
    ctx.beginPath();
    ctx.roundRect(kx + kw / 2 - width / 2, y - 10, width, 20, 5);
    ctx.fill();
    ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
    ctx.fillText(keys, kx + kw / 2, y + 0.5);
    ctx.font = '600 10.5px system-ui, sans-serif';
    ctx.fillStyle = LABEL;
    ctx.fillText(action, kx + kw / 2, y + 19);
  });
}

/** Reflections on the well's glass, drawn over the blocks. */
function paintGlass(ctx: CanvasRenderingContext2D): void {
  const sheen = ctx.createLinearGradient(0, 0, WELL_W, WELL_H * 0.7);
  sheen.addColorStop(0, 'rgb(255 255 255 / 0.08)');
  sheen.addColorStop(0.3, 'rgb(255 255 255 / 0.015)');
  sheen.addColorStop(0.55, 'rgb(255 255 255 / 0)');
  sheen.addColorStop(0.56, 'rgb(255 255 255 / 0.03)');
  sheen.addColorStop(0.64, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, WELL_W, WELL_H);
  ctx.strokeStyle = 'rgb(255 255 255 / 0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, WELL_W - 1, WELL_H - 1);
}
