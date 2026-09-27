/**
 * Drawing the minefield: the tray it sits in, the tiles from the sprite
 * atlas with their animations, and the effects over them.
 */
import { FLAG, OPEN, QUESTION } from './board';
import { DROP, EDGE, LONG_PRESS, POP, SWEEP } from './constants';
import type { MinesweeperGame } from './model';
import { CELL, type SpriteName } from './sprites';

export const BACKGROUND = '#141a24';

const NUMBERS: SpriteName[] = ['open', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'];

/** The desk and the bevelled metal tray the cells sit in; painted once. */
export function paintBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cols: number,
  rows: number,
): void {
  const desk = ctx.createRadialGradient(
    width / 2,
    height * 0.35,
    0,
    width / 2,
    height / 2,
    Math.hypot(width, height) * 0.6,
  );
  desk.addColorStop(0, '#263041');
  desk.addColorStop(1, BACKGROUND);
  ctx.fillStyle = desk;
  ctx.fillRect(0, 0, width, height);

  const m = 8;
  const w = width - m * 2;
  const h = height - m * 2;
  // Shadow the tray casts on the desk.
  ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
  ctx.beginPath();
  ctx.roundRect(m + 1, m + 4, w, h, 12);
  ctx.fill();

  const metal = ctx.createLinearGradient(0, m, 0, m + h);
  metal.addColorStop(0, '#6d7d93');
  metal.addColorStop(0.08, '#56657b');
  metal.addColorStop(1, '#343f50');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.roundRect(m, m, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(m + 0.6, m + 0.6, w - 1.2, h - 1.2, 11.5);
  ctx.stroke();

  // Brushed-metal streaks.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(m, m, w, h, 12);
  ctx.clip();
  for (let y = m; y < m + h; y += 2) {
    ctx.fillStyle = `rgb(255 255 255 / ${(0.012 + ((y * 7919) % 13) / 700).toFixed(3)})`;
    ctx.fillRect(m, y, w, 1);
  }
  ctx.restore();

  // Screw heads in the corners.
  for (const [sx, sy] of [
    [m + 8, m + 8],
    [width - m - 8, m + 8],
    [m + 8, height - m - 8],
    [width - m - 8, height - m - 8],
  ] as const) {
    const head = ctx.createRadialGradient(sx - 1, sy - 1, 0.5, sx, sy, 3.2);
    head.addColorStop(0, '#dfe5ec');
    head.addColorStop(1, '#5d6878');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgb(30 36 46 / 0.7)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(sx - 1.8, sy + 1.2);
    ctx.lineTo(sx + 1.8, sy - 1.2);
    ctx.stroke();
  }

  // The well the cells sit in, sunk into the tray.
  const fw = cols * CELL;
  const fh = rows * CELL;
  ctx.fillStyle = '#1d2530';
  ctx.beginPath();
  ctx.roundRect(EDGE - 4, EDGE - 4, fw + 8, fh + 8, 6);
  ctx.fill();
  ctx.fillStyle = '#8796ab';
  ctx.fillRect(EDGE, EDGE, fw, fh);
  const lip = ctx.createLinearGradient(0, EDGE + fh, 0, EDGE + fh + 4);
  lip.addColorStop(0, 'rgb(255 255 255 / 0.25)');
  lip.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = lip;
  ctx.fillRect(EDGE - 4, EDGE + fh + 4, fw + 8, 1.2);
}

const easeOutBack = (t: number) => {
  const c = 1.9;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

export function renderField(ctx: CanvasRenderingContext2D, game: MinesweeperGame): void {
  const { atlas, board, time } = game;
  atlas.prepare(ctx.getTransform().a);

  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, game.width, game.height);
  ctx.save();
  game.shake.apply(ctx);
  game.backdrop.draw(ctx);

  const status = game.status.value;
  const cols = game.cols;
  const lost = status === 'lost';

  // A paused board is covered, so pausing can't be used to think.
  if (status === 'paused') {
    for (let i = 0; i < board.size; i++) {
      atlas.draw(ctx, 'tile', EDGE + (i % cols) * CELL, EDGE + Math.floor(i / cols) * CELL);
    }
    ctx.restore();
    return;
  }

  // Popping tiles and landing flags are drawn after the board, over their neighbours.
  let popping = false;
  for (let i = 0; i < board.size; i++) {
    const x = EDGE + (i % cols) * CELL;
    const y = EDGE + Math.floor(i / cols) * CELL;
    const state = board.state[i];
    const mine = board.mine[i] === 1;

    if (state === OPEN) {
      const at = game.revealAt[i] ?? 0;
      if (time < at) {
        atlas.draw(ctx, 'tile', x, y);
        continue;
      }
      if (mine) {
        atlas.draw(ctx, i === game.hitCell ? 'hit' : 'open', x, y);
        atlas.draw(ctx, 'mine', x, y);
      } else {
        atlas.draw(ctx, NUMBERS[board.count[i] ?? 0] ?? 'open', x, y);
      }
      if (time - at < POP) popping = true;
      continue;
    }

    if (lost && mine && state !== FLAG) {
      const at = game.boomAt[i] ?? 0;
      if (time >= at) {
        atlas.draw(ctx, 'open', x, y);
        atlas.draw(ctx, 'mine', x, y);
        if (time - at < POP) popping = true;
        continue;
      }
    }
    if (lost && state === FLAG && !mine) {
      atlas.draw(ctx, 'open', x, y);
      ctx.globalAlpha = 0.45;
      atlas.draw(ctx, 'mine', x, y);
      ctx.globalAlpha = 1;
      atlas.draw(ctx, 'cross', x, y);
      continue;
    }

    if (game.pressed[i] === 1) {
      atlas.draw(ctx, 'open', x, y);
      continue;
    }
    atlas.draw(ctx, game.hover === i && game.interactive ? 'tileHover' : 'tile', x, y);
    if (state === FLAG || state === QUESTION) {
      const k = (time - (game.markAt[i] ?? 0)) / DROP;
      if (k >= 1) atlas.draw(ctx, state === FLAG ? 'flag' : 'question', x, y);
      else if (k >= 0) popping = true;
    }
  }

  if (popping) drawPopping(ctx, game);
  if (time - game.lostAt < 0.35) drawFlash(ctx, game);
  if (status === 'won') drawSweep(ctx, game);
  drawCursor(ctx, game);

  game.particles.draw(ctx);
  game.confetti.draw(ctx);
  ctx.restore();
}

/** Tiles lifting off opened cells, and flags dropping onto covered ones. */
function drawPopping(ctx: CanvasRenderingContext2D, game: MinesweeperGame): void {
  const { atlas, board, time } = game;
  const cols = game.cols;
  const lost = game.status.value === 'lost';
  for (let i = 0; i < board.size; i++) {
    const x = EDGE + (i % cols) * CELL;
    const y = EDGE + Math.floor(i / cols) * CELL;
    const state = board.state[i];
    let at: number;
    if (state === OPEN) at = game.revealAt[i] ?? 0;
    else if (lost && board.mine[i] === 1 && state !== FLAG) at = game.boomAt[i] ?? 0;
    else if (state === FLAG || state === QUESTION) {
      const k = (time - (game.markAt[i] ?? 0)) / DROP;
      if (k < 0 || k >= 1) continue;
      ctx.globalAlpha = Math.min(1, k * 3);
      atlas.drawScaled(
        ctx,
        state === FLAG ? 'flag' : 'question',
        x,
        y,
        easeOutBack(k),
        (1 - k) * 10,
      );
      ctx.globalAlpha = 1;
      continue;
    } else continue;
    const k = (time - at) / POP;
    if (k < 0 || k >= 1) continue;
    ctx.globalAlpha = 1 - k;
    atlas.drawScaled(ctx, 'tile', x, y, 1 + 0.12 * k - 0.5 * k * k, k * 6);
    ctx.globalAlpha = 1;
  }
}

/** The flash of the mine that was stepped on. */
function drawFlash(ctx: CanvasRenderingContext2D, game: MinesweeperGame): void {
  if (game.hitCell < 0) return;
  const k = (game.time - game.lostAt) / 0.35;
  const { x, y } = game.centre(game.hitCell);
  const r = CELL * (0.6 + k * 2.4);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, `rgb(255 244 200 / ${(1 - k) * 0.95})`);
  glow.addColorStop(0.4, `rgb(255 150 40 / ${(1 - k) * 0.6})`);
  glow.addColorStop(1, 'rgb(255 80 20 / 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A band of light sweeping diagonally over a cleared board. */
function drawSweep(ctx: CanvasRenderingContext2D, game: MinesweeperGame): void {
  const since = game.time - game.winAt;
  if (since < 0 || since > SWEEP) return;
  const cols = game.cols;
  const span = cols + game.rows + 6;
  const pos = (since / SWEEP) * span - 3;
  ctx.fillStyle = '#fff';
  for (let i = 0; i < game.board.size; i++) {
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    const d = Math.abs(cx + cy - pos);
    if (d >= 3) continue;
    ctx.globalAlpha = 0.42 * (1 - d / 3);
    ctx.fillRect(EDGE + cx * CELL, EDGE + cy * CELL, CELL, CELL);
  }
  ctx.globalAlpha = 1;
}

/** The keyboard cursor, and the ring that fills during a long press. */
function drawCursor(ctx: CanvasRenderingContext2D, game: MinesweeperGame): void {
  if (!game.interactive) return;
  if (game.keyboard && game.cursor >= 0) {
    const x = EDGE + (game.cursor % game.cols) * CELL;
    const y = EDGE + Math.floor(game.cursor / game.cols) * CELL;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgb(20 26 36 / 0.6)';
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, CELL - 2, CELL - 2, 6);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#ffb300';
    ctx.stroke();
  }
  const press = game.press;
  if (press?.button !== 0 || press.consumed || press.cell < 0) return;
  if (game.board.isOpen(press.cell)) return;
  const held = game.time - press.start;
  const delay = 0.18;
  if (held < delay) return;
  const k = Math.min(1, (held - delay) / (LONG_PRESS - delay));
  const { x, y } = game.centre(press.cell);
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgb(0 0 0 / 0.3)';
  ctx.beginPath();
  ctx.arc(x, y, CELL * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#e5271b';
  ctx.beginPath();
  ctx.arc(x, y, CELL * 0.36, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
  ctx.stroke();
}
