/**
 * The score display on the apron: a 128 × 16 dot-matrix panel glowing
 * amber, like the ones pinball machines had in the nineties. It is
 * repainted only when what it shows changes.
 */
import { Layer } from '../engine';

export const DOTS_X = 128;
export const DOTS_Y = 16;
const PITCH = 3;

/** A 5 × 7 font, one byte per column, lowest bit at the top. */
const FONT: Record<string, number[]> = {
  ' ': [0, 0, 0, 0, 0],
  A: [0x7c, 0x12, 0x11, 0x12, 0x7c],
  B: [0x7f, 0x49, 0x49, 0x49, 0x36],
  C: [0x3e, 0x41, 0x41, 0x41, 0x22],
  D: [0x7f, 0x41, 0x41, 0x22, 0x1c],
  E: [0x7f, 0x49, 0x49, 0x49, 0x41],
  F: [0x7f, 0x09, 0x09, 0x09, 0x01],
  G: [0x3e, 0x41, 0x49, 0x49, 0x7a],
  H: [0x7f, 0x08, 0x08, 0x08, 0x7f],
  I: [0x00, 0x41, 0x7f, 0x41, 0x00],
  J: [0x20, 0x40, 0x41, 0x3f, 0x01],
  K: [0x7f, 0x08, 0x14, 0x22, 0x41],
  L: [0x7f, 0x40, 0x40, 0x40, 0x40],
  M: [0x7f, 0x02, 0x0c, 0x02, 0x7f],
  N: [0x7f, 0x04, 0x08, 0x10, 0x7f],
  O: [0x3e, 0x41, 0x41, 0x41, 0x3e],
  P: [0x7f, 0x09, 0x09, 0x09, 0x06],
  Q: [0x3e, 0x41, 0x51, 0x21, 0x5e],
  R: [0x7f, 0x09, 0x19, 0x29, 0x46],
  S: [0x46, 0x49, 0x49, 0x49, 0x31],
  T: [0x01, 0x01, 0x7f, 0x01, 0x01],
  U: [0x3f, 0x40, 0x40, 0x40, 0x3f],
  V: [0x1f, 0x20, 0x40, 0x20, 0x1f],
  W: [0x3f, 0x40, 0x38, 0x40, 0x3f],
  X: [0x63, 0x14, 0x08, 0x14, 0x63],
  Y: [0x07, 0x08, 0x70, 0x08, 0x07],
  Z: [0x61, 0x51, 0x49, 0x45, 0x43],
  '0': [0x3e, 0x51, 0x49, 0x45, 0x3e],
  '1': [0x00, 0x42, 0x7f, 0x40, 0x00],
  '2': [0x42, 0x61, 0x51, 0x49, 0x46],
  '3': [0x21, 0x41, 0x45, 0x4b, 0x31],
  '4': [0x18, 0x14, 0x12, 0x7f, 0x10],
  '5': [0x27, 0x45, 0x45, 0x45, 0x39],
  '6': [0x3c, 0x4a, 0x49, 0x49, 0x30],
  '7': [0x01, 0x71, 0x09, 0x05, 0x03],
  '8': [0x36, 0x49, 0x49, 0x49, 0x36],
  '9': [0x06, 0x49, 0x49, 0x29, 0x1e],
  '!': [0x00, 0x00, 0x5f, 0x00, 0x00],
  ',': [0x00, 0x50, 0x30, 0x00, 0x00],
  '.': [0x00, 0x60, 0x60, 0x00, 0x00],
  '-': [0x08, 0x08, 0x08, 0x08, 0x08],
  '+': [0x08, 0x08, 0x3e, 0x08, 0x08],
  ':': [0x00, 0x36, 0x36, 0x00, 0x00],
  '/': [0x20, 0x10, 0x08, 0x04, 0x02],
  '?': [0x02, 0x01, 0x51, 0x09, 0x06],
};

/** Dot brightness, 0–2 (off, dim, full), row by row. */
const dots = new Uint8Array(DOTS_X * DOTS_Y);

/**
 * Sets `text` into the dots, centred, at `row` (its top). `tall` doubles
 * its height, for short announcements.
 */
function write(text: string, row: number, level: number, tall: boolean): void {
  const width = text.length * 6 - 1;
  let x = Math.floor((DOTS_X - width) / 2);
  for (const char of text) {
    const columns = FONT[char] ?? FONT[' '] ?? [];
    for (const bits of columns) {
      for (let bit = 0; bit < 7; bit++) {
        if (!(bits & (1 << bit))) continue;
        const rows = tall ? [row + bit * 2, row + bit * 2 + 1] : [row + bit];
        for (const y of rows) {
          if (x >= 0 && x < DOTS_X && y >= 0 && y < DOTS_Y) dots[y * DOTS_X + x] = level;
        }
      }
      x++;
    }
    x++;
  }
}

export class DotMatrix {
  readonly width = DOTS_X * PITCH;
  readonly height = DOTS_Y * PITCH;
  private top = '';
  private bottom = '';
  private readonly layer = new Layer(this.width, this.height, (ctx) => this.paint(ctx));

  /** Shows two lines; a lone short line is shown tall. */
  show(top: string, bottom = ''): void {
    if (top === this.top && bottom === this.bottom) return;
    this.top = top;
    this.bottom = bottom;
    this.layer.invalidate();
  }

  draw(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    this.layer.draw(ctx, x, y);
  }

  private paint(ctx: CanvasRenderingContext2D): void {
    dots.fill(0);
    if (!this.bottom && this.top.length <= 10) {
      write(this.top, 1, 2, true);
    } else {
      write(this.top, 0, 2, false);
      write(this.bottom, 9, 1, false);
    }
    ctx.fillStyle = '#0c0603';
    ctx.fillRect(0, 0, this.width, this.height);
    const half = PITCH / 2;
    // Unlit dots first, then the glow of lit ones, then their cores.
    ctx.fillStyle = '#2a1407';
    for (let i = 0; i < dots.length; i++) {
      if (dots[i]) continue;
      const x = (i % DOTS_X) * PITCH + half;
      const y = Math.floor(i / DOTS_X) * PITCH + half;
      ctx.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
    }
    for (const [level, color, size] of [
      [2, 'rgb(255 120 20 / 0.28)', 1.9],
      [1, 'rgb(255 120 20 / 0.16)', 1.8],
      [2, '#ff9a2e', 1.15],
      [1, '#b8611c', 1.1],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < dots.length; i++) {
        if (dots[i] !== level) continue;
        const x = (i % DOTS_X) * PITCH + half;
        const y = Math.floor(i / DOTS_X) * PITCH + half;
        ctx.moveTo(x + size, y);
        ctx.arc(x, y, size, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
}
