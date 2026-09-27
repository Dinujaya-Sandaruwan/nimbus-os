/**
 * Draws a frame of Cloud Hopper: the parallax backdrop, the cached terrain,
 * the tiles that change, platforms, flags, critters, the hero, effects and
 * the on-screen hearts, gems and clock. Everything is at 1 unit per pixel
 * and scaled up without smoothing.
 */
import { lerp } from '../engine';
import { HERO_H, HERO_W, MAX_HEARTS, type Hero } from './hero';
import { LEVELS } from './levels';
import type { PlatformerGame } from './model';
import { sprites, type Facing, type HeroPose, type Sprite } from './sprites';
import { CHUNK_COLS, STRIP_W, VIEW_H, VIEW_W, paintChunk, type Theme } from './themes';
import { POLE_TILES, T, TILE, type Enemy, type Flag, type World } from './world';

type Ctx = CanvasRenderingContext2D;

const RUN_POSES: HeroPose[] = ['run0', 'run1', 'run2', 'run3'];
/** A ?-block's shimmer: mostly still, now and then a glint. */
const SHIMMER = [0, 1, 2, 1, 0, 0, 0, 0];
const LABELS = LEVELS.map((level, i) => [`WORLD ${i + 1}`, level.name] as const);

const chunkCache = new WeakMap<World, (Sprite | undefined)[]>();
let clockValue = -1;
let clockText = '';

function blit(ctx: Ctx, image: Sprite | undefined, x: number, y: number): void {
  if (image) ctx.drawImage(image, Math.round(x), Math.round(y));
}

function side(facing: Facing | undefined, dir: number): Sprite | undefined {
  return dir > 0 ? facing?.right : facing?.left;
}

export function renderGame(ctx: Ctx, game: PlatformerGame, alpha: number): void {
  const look = game.look;
  const camX = Math.round(lerp(game.prevCamX, game.camX, alpha));
  const camY = Math.round(lerp(game.prevCamY, game.camY, alpha));

  ctx.drawImage(look.sky, 0, 0);
  strip(ctx, look.far, camX * look.farSpeed, camY * 0.3);
  strip(ctx, look.near, camX * look.nearSpeed, camY * 0.6);

  ctx.save();
  game.shake.apply(ctx);
  ctx.translate(-camX, -camY);
  terrain(ctx, game.world, camX);
  items(ctx, game);
  tiles(ctx, game, look, camX);
  platforms(ctx, game, alpha);
  flags(ctx, game);
  enemies(ctx, game, camX);
  hero(ctx, game, alpha);
  game.dust.draw(ctx);
  game.debris.draw(ctx);
  game.sparks.draw(ctx);
  game.floaters.draw(ctx);
  ctx.restore();

  hud(ctx, game);
  banner(ctx, game);
}

/** A repeating parallax strip scrolled `offset` units. */
function strip(ctx: Ctx, image: Sprite, offset: number, rise: number): void {
  const x = -(Math.round(offset) % STRIP_W);
  const y = -Math.round(rise);
  ctx.drawImage(image, x, y);
  if (x + STRIP_W < VIEW_W) ctx.drawImage(image, x + STRIP_W, y);
}

/** The unchanging tiles, painted a chunk at a time as they come into view. */
function terrain(ctx: Ctx, world: World, camX: number): void {
  let chunks = chunkCache.get(world);
  if (!chunks) {
    chunks = [];
    chunkCache.set(world, chunks);
  }
  const span = CHUNK_COLS * TILE;
  for (let i = Math.floor(camX / span); i * span < camX + VIEW_W; i++) {
    let chunk = chunks[i];
    if (!chunk) {
      chunk = paintChunk(world, world.theme, i * CHUNK_COLS);
      chunks[i] = chunk;
    }
    ctx.drawImage(chunk, i * span, 0);
  }
}

/** Hearts and coins popping out of blocks, drawn behind the blocks. */
function items(ctx: Ctx, game: PlatformerGame): void {
  const s = sprites();
  for (const item of game.items) {
    if (item.kind === 'heart') {
      blit(ctx, s.heart, item.x - 0.5, item.y);
    } else {
      blit(ctx, s.coins[Math.floor(item.t * 16) % 4], item.x, item.y);
    }
  }
}

function bumpOffset(game: PlatformerGame, col: number, row: number): number {
  for (const bump of game.bumps) {
    if (bump.col === col && bump.row === row) return -Math.sin((bump.t / 0.2) * Math.PI) * 5;
  }
  return 0;
}

/** Tiles that change or move: blocks, springs, coins, gems, liquid surfaces. */
function tiles(ctx: Ctx, game: PlatformerGame, look: Theme, camX: number): void {
  const s = sprites();
  const world = game.world;
  const clock = game.clock;
  const question = s.question[SHIMMER[Math.floor(clock * 8) % SHIMMER.length] ?? 0];
  const coin = s.coins[Math.floor(clock * 8) % 4];
  const surface = look.surface[Math.floor(clock * 8) % 8];
  const first = Math.floor(camX / TILE);
  const last = Math.floor((camX + VIEW_W) / TILE);
  for (let row = 0; row < world.rows; row++) {
    const y = row * TILE;
    for (let col = first; col <= last; col++) {
      const tile = world.at(col, row);
      if (tile === T.EMPTY || tile === T.GROUND) continue;
      const x = col * TILE;
      if (tile === T.LIQUID) {
        if (world.at(col, row - 1) !== T.LIQUID) blit(ctx, surface, x, y);
      } else if (tile === T.BRICK) {
        blit(ctx, look.brick, x, y + bumpOffset(game, col, row));
      } else if (tile === T.COIN_BLOCK || tile === T.HEART_BLOCK) {
        blit(ctx, question, x, y + bumpOffset(game, col, row));
      } else if (tile === T.USED) {
        blit(ctx, s.used, x, y + bumpOffset(game, col, row));
      } else if (tile === T.SPRING) {
        const squashed = game.spring.col === col && game.spring.row === row && game.spring.t < 0.15;
        blit(ctx, squashed ? s.spring[1] : s.spring[0], x, y);
      } else if (tile === T.COIN) {
        blit(ctx, coin, x + 4, y + 2);
      } else if (tile === T.GEM) {
        const bob = Math.round(Math.sin(clock * 3 + col) * 1.5);
        blit(ctx, s.gem, x + 3, y + 4 + bob);
        // A glint that crosses the gem now and then.
        const glint = (clock * 1.3 + col * 0.37) % 2;
        if (glint < 0.25) {
          const size = glint < 0.12 ? 2 : 1;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 11, y + 3 + bob - size, 1, size * 2 + 1);
          ctx.fillRect(x + 11 - size, y + 3 + bob, size * 2 + 1, 1);
        }
      }
    }
  }
}

function platforms(ctx: Ctx, game: PlatformerGame, alpha: number): void {
  for (const p of game.world.platforms) {
    blit(ctx, game.look.platform, lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha));
  }
}

/** A cloth on a pole, rippling: `width` wide, hanging left or right. */
function cloth(
  ctx: Ctx,
  x: number,
  y: number,
  width: number,
  dir: number,
  clock: number,
  color: string,
  edge: string,
): void {
  for (let i = 0; i < width; i++) {
    const ripple = Math.round(Math.sin(clock * 7 - i * 0.7) * (i / width) * 1.5);
    const half = Math.max(1, Math.round(4 * (1 - i / width)));
    const cx = x + dir * i;
    ctx.fillStyle = edge;
    ctx.fillRect(cx, y + ripple + 4 - half - 1, 1, half * 2 + 2);
    ctx.fillStyle = color;
    ctx.fillRect(cx, y + ripple + 4 - half, 1, half * 2);
  }
}

function flags(ctx: Ctx, game: PlatformerGame): void {
  const clock = game.clock;
  for (const flag of game.world.checkpoints) checkpoint(ctx, flag, clock);

  const goal = game.world.goal;
  const x = goal.col * TILE + 7;
  const ground = (goal.row + 1) * TILE;
  const top = ground - POLE_TILES * TILE;
  ctx.fillStyle = '#1e2433';
  ctx.fillRect(x - 1, top + 4, 4, ground - top - 4);
  ctx.fillStyle = '#e8ecf4';
  ctx.fillRect(x, top + 4, 2, ground - top - 4);
  ctx.fillStyle = '#aab2c4';
  ctx.fillRect(x + 1, top + 4, 1, ground - top - 4);
  // A golden knob on top and a stone foot.
  ctx.fillStyle = '#8a5a00';
  ctx.fillRect(x - 2, top, 6, 6);
  ctx.fillStyle = '#ffd23a';
  ctx.fillRect(x - 1, top, 4, 5);
  ctx.fillStyle = '#fff1b0';
  ctx.fillRect(x - 1, top + 1, 1, 2);
  ctx.fillStyle = '#3a3440';
  ctx.fillRect(x - 5, ground - 6, 12, 6);
  ctx.fillStyle = '#6e6874';
  ctx.fillRect(x - 4, ground - 6, 10, 2);
  cloth(ctx, x - 1, top + 8 + Math.round(game.flagDrop), 16, -1, clock, '#f0304a', '#8a1a22');
  // A white star on the cloth.
  const sy = top + 11 + Math.round(game.flagDrop);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 9, sy, 3, 1);
  ctx.fillRect(x - 8, sy - 1, 1, 3);
}

function checkpoint(ctx: Ctx, flag: Flag, clock: number): void {
  const x = flag.col * TILE + 7;
  const ground = (flag.row + 1) * TILE;
  const top = ground - 3 * TILE + 4;
  ctx.fillStyle = '#1e2433';
  ctx.fillRect(x - 1, top, 4, ground - top);
  ctx.fillStyle = '#c8cedc';
  ctx.fillRect(x, top, 2, ground - top);
  ctx.fillStyle = flag.reached ? '#ffd23a' : '#7a8294';
  ctx.fillRect(x - 1, top - 3, 4, 4);
  const y = flag.reached ? top + 1 : ground - 16;
  if (flag.reached) cloth(ctx, x + 2, y, 12, 1, clock, '#4ce06a', '#1f7a34');
  else cloth(ctx, x + 2, y, 10, 1, clock * 0.3, '#8a92a6', '#4a5064');
}

function enemies(ctx: Ctx, game: PlatformerGame, camX: number): void {
  const s = sprites().enemies;
  for (const e of game.enemies) {
    if (e.state === 'gone' || e.x > camX + VIEW_W + 16 || e.x + e.w < camX - 16) continue;
    const image = enemySprite(s, e);
    const x = Math.round(e.x + e.w / 2 - 8);
    const y = Math.round(e.kind === 'flyer' ? e.y + e.h / 2 - 8 : e.y + e.h - 16);
    if (e.state !== 'knocked') {
      blit(ctx, image, x, y);
      continue;
    }
    if (!image) continue;
    ctx.save();
    ctx.translate(x + 8, y + 8);
    ctx.scale(1, -1);
    ctx.drawImage(image, -8, -8);
    ctx.restore();
  }
}

function enemySprite(s: ReturnType<typeof sprites>['enemies'], e: Enemy): Sprite | undefined {
  if (e.state === 'squashed') return side(s.flat, e.dir);
  if (e.kind === 'walker') return side(s.walker[Math.floor(e.t * 6) % 2], e.dir);
  if (e.kind === 'spiky') return side(s.spiky[Math.floor(e.t * 5) % 2], e.dir);
  if (e.kind === 'hopper') return side(s.hopper[e.grounded ? 0 : 1], e.dir);
  return side(s.flyer[Math.floor(e.t * 10) % 2], e.dir);
}

function pose(game: PlatformerGame, h: Hero): HeroPose {
  if (game.phase === 'dying' || h.lock > 0) return 'hurt';
  if (!h.grounded) return h.vy < 0 ? 'jump' : 'fall';
  if (h.skid) return 'skid';
  if (Math.abs(h.vx) > 5) return RUN_POSES[Math.floor(h.stride) % 4] ?? 'run0';
  return h.idle % 3.2 > 3.05 ? 'blink' : 'idle';
}

function hero(ctx: Ctx, game: PlatformerGame, alpha: number): void {
  const h = game.hero;
  if (!h.visible) return;
  const blinking = game.phase === 'play' && h.invulnerable > 0;
  if (blinking && Math.floor(h.invulnerable * 16) % 2 === 1) return;
  const image = side(sprites().hero[pose(game, h)], h.facing);
  const x = lerp(h.prevX, h.x, alpha) + HERO_W / 2 - 8;
  const y = lerp(h.prevY, h.y, alpha) + HERO_H - 16;
  blit(ctx, image, x, y);
}

/** Hearts and gems at the top left, the clock at the top right. */
function hud(ctx: Ctx, game: PlatformerGame): void {
  const s = sprites();
  for (let i = 0; i < MAX_HEARTS; i++) {
    blit(ctx, i < game.hero.hearts ? s.heart : s.heartEmpty, 6 + i * 11, 6);
  }
  for (let i = 0; i < game.world.gems; i++) {
    ctx.globalAlpha = i < game.gemsFound ? 1 : 0.3;
    blit(ctx, s.gem, 44 + i * 12, 6);
  }
  ctx.globalAlpha = 1;

  const seconds = Math.ceil(game.timeLeft);
  if (seconds !== clockValue) {
    clockValue = seconds;
    clockText = `TIME ${String(seconds).padStart(3, '0')}`;
  }
  const hurry = seconds < 60 && Math.floor(game.clock * 4) % 2 === 0;
  ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgb(0 0 0 / 0.6)';
  ctx.strokeText(clockText, VIEW_W - 6, 6);
  ctx.fillStyle = hurry ? '#ff6a6a' : '#ffffff';
  ctx.fillText(clockText, VIEW_W - 6, 6);
}

/** The world's name as a level starts. */
function banner(ctx: Ctx, game: PlatformerGame): void {
  if (game.banner <= 0 || game.status.value !== 'playing') return;
  const [world, name] = LABELS[game.level.value] ?? ['', ''];
  const fade = Math.min(1, game.banner / 0.4, (2.4 - game.banner) / 0.25);
  ctx.globalAlpha = Math.max(0, fade);
  ctx.fillStyle = 'rgb(10 14 30 / 0.6)';
  ctx.fillRect(0, VIEW_H / 2 - 26, VIEW_W, 44);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23a';
  ctx.font = '700 8px system-ui, sans-serif';
  ctx.fillText(world, VIEW_W / 2, VIEW_H / 2 - 15);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(name, VIEW_W / 2, VIEW_H / 2 + 3);
  ctx.globalAlpha = 1;
}
