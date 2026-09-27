/**
 * The destructible parts of the scene: the four shields, which shots,
 * bombs and low-marching aliens chip away pixel by pixel, and the ground
 * line, which bombs pit.
 */
import { SHIELD, W, seeded, shade, widthOf, type Bitmap } from './art';

const SHIELD_W = widthOf(SHIELD);
const SHIELD_H = SHIELD.length;
const SHIELD_COLOR = '#4cf06f';
/** Canvas pixels per art pixel of a shield's picture. */
const RES = 4;

/** Each shield pixel's colour: lighter at the top, with a little grain. */
const PIXEL_COLORS: string[] = (() => {
  const random = seeded(3);
  const colors: string[] = [];
  for (let y = 0; y < SHIELD_H; y++) {
    for (let x = 0; x < SHIELD_W; x++) {
      const light = 0.28 - (y / SHIELD_H) * 0.45 + (random() - 0.5) * 0.14;
      colors.push(shade(SHIELD_COLOR, light));
    }
  }
  return colors;
})();

export class Shield {
  readonly w = SHIELD_W;
  readonly h = SHIELD_H;
  private readonly mask = new Uint8Array(SHIELD_W * SHIELD_H);
  private canvas: HTMLCanvasElement | null = null;
  private dirty = true;

  constructor(
    readonly x: number,
    readonly y: number,
  ) {
    this.reset();
  }

  reset(): void {
    for (let y = 0; y < SHIELD_H; y++) {
      for (let x = 0; x < SHIELD_W; x++) {
        this.mask[y * SHIELD_W + x] = SHIELD[y]?.[x] === '#' ? 1 : 0;
      }
    }
    this.dirty = true;
  }

  private at(x: number, y: number): boolean {
    const lx = Math.floor(x - this.x);
    const ly = Math.floor(y - this.y);
    if (lx < 0 || ly < 0 || lx >= SHIELD_W || ly >= SHIELD_H) return false;
    return this.mask[ly * SHIELD_W + lx] === 1;
  }

  /** Whether a box overlaps the shield's outline at all. */
  near(x: number, y: number, w: number, h: number): boolean {
    return x < this.x + SHIELD_W && x + w > this.x && y < this.y + SHIELD_H && y + h > this.y;
  }

  /**
   * The first solid pixel in a column between two heights, scanning from
   * `from` towards `to`, or null.
   */
  scan(x: number, from: number, to: number): number | null {
    const step = to >= from ? 1 : -1;
    for (let y = Math.floor(from); step > 0 ? y <= to : y >= to; y += step) {
      if (this.at(x, y)) return y;
    }
    return null;
  }

  /** Blasts a crater shaped like `splat`, centred on a point. */
  erode(splat: Bitmap, cx: number, cy: number): void {
    const sw = widthOf(splat);
    const left = Math.round(cx - sw / 2);
    const top = Math.round(cy - splat.length / 2);
    splat.forEach((row, sy) => {
      for (let sx = 0; sx < sw; sx++) {
        // Ragged edges: now and then a pixel survives or an extra one goes.
        const hit = row[sx] === '#' ? Math.random() > 0.08 : Math.random() < 0.06;
        if (hit) this.clear(left + sx, top + sy);
      }
    });
  }

  /** Clears every pixel under a box, e.g. an alien marching through. */
  clearBox(x: number, y: number, w: number, h: number): void {
    for (let py = Math.floor(y); py < y + h; py++) {
      for (let px = Math.floor(x); px < x + w; px++) this.clear(px, py);
    }
  }

  private clear(x: number, y: number): void {
    const lx = x - this.x;
    const ly = y - this.y;
    if (lx < 0 || ly < 0 || lx >= SHIELD_W || ly >= SHIELD_H) return;
    const i = ly * SHIELD_W + lx;
    if (this.mask[i] === 0) return;
    this.mask[i] = 0;
    this.dirty = true;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = SHIELD_W * RES;
      this.canvas.height = SHIELD_H * RES;
    }
    if (this.dirty) {
      this.dirty = false;
      const picture = this.canvas.getContext('2d');
      if (picture) {
        picture.clearRect(0, 0, this.canvas.width, this.canvas.height);
        for (let i = 0; i < this.mask.length; i++) {
          if (this.mask[i] === 0) continue;
          picture.fillStyle = PIXEL_COLORS[i] ?? SHIELD_COLOR;
          picture.fillRect((i % SHIELD_W) * RES, Math.floor(i / SHIELD_W) * RES, RES, RES);
        }
      }
    }
    ctx.drawImage(this.canvas, this.x, this.y, SHIELD_W, SHIELD_H);
  }
}

/** The line the cannon rides along; bombs that reach it pit it. */
export class Ground {
  private readonly mask = new Uint8Array(W);

  constructor(readonly y: number) {
    this.reset();
  }

  reset(): void {
    this.mask.fill(1);
  }

  pit(x: number): void {
    const center = Math.round(x);
    for (let px = center - 1; px <= center + 1; px++) {
      if (px >= 0 && px < W && (px === center || Math.random() < 0.6)) this.mask[px] = 0;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    let start = -1;
    for (let x = 0; x <= W; x++) {
      const on = x < W && this.mask[x] === 1;
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        ctx.fillStyle = 'rgb(76 240 111 / 0.18)';
        ctx.fillRect(start, this.y - 1, x - start, 3);
        ctx.fillStyle = '#4cf06f';
        ctx.fillRect(start, this.y, x - start, 1);
        start = -1;
      }
    }
  }
}
