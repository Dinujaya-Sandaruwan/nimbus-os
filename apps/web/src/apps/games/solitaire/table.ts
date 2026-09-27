/**
 * The table the cards lie on: where each pile sits, the green felt with
 * its outlined places, and the sounds of cards being handled.
 */
import { note, type GameSound } from '../engine';
import { CARD_H, CARD_W, RADIUS, roundRect } from './cards';
import { FOUNDATION, STOCK, TABLEAU, WASTE } from './rules';

export const WIDTH = 700;
export const HEIGHT = 540;
/** Space between the seven columns and at the edges. */
const GAP = (WIDTH - CARD_W * 7) / 8;
export const TOP = 16;
export const TABLEAU_Y = TOP + CARD_H + 22;
/** Tableau piles squeeze together to end above this. */
export const TABLEAU_BOTTOM = HEIGHT - 10;
/** Fanned card spacing in the tableau (face down, face up) and on the waste. */
export const FAN_DOWN = 7;
export const FAN_UP = 24;
export const FAN_WASTE = 17;

export const columnX = (column: number) => GAP + column * (CARD_W + GAP);

/** The empty place of a pile. */
export function slotX(pile: number): number {
  if (pile === STOCK) return columnX(0);
  if (pile === WASTE) return columnX(1);
  if (pile < TABLEAU) return columnX(3 + pile - FOUNDATION);
  return columnX(pile - TABLEAU);
}

export const slotY = (pile: number) => (pile < TABLEAU ? TOP : TABLEAU_Y);

/** A tile of fine grain for the felt. */
function grain(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const image = ctx.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    const light = Math.random() < 0.5;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = light ? 255 : 0;
    image.data[i + 3] = Math.random() * 26;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function outline(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  roundRect(ctx, x + 0.5, y + 0.5, CARD_W - 1, CARD_H - 1, RADIUS);
  ctx.fillStyle = 'rgb(0 0 0 / 0.1)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgb(255 255 255 / 0.16)';
  ctx.stroke();
}

/** The felt, lit from above, with the piles' empty places marked. */
export function paintFelt(ctx: CanvasRenderingContext2D): void {
  const light = ctx.createRadialGradient(
    WIDTH / 2,
    HEIGHT * 0.38,
    40,
    WIDTH / 2,
    HEIGHT * 0.45,
    WIDTH * 0.72,
  );
  light.addColorStop(0, '#2f8a4c');
  light.addColorStop(0.55, '#237140');
  light.addColorStop(1, '#154a29');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const pattern = ctx.createPattern(grain(), 'repeat');
  if (pattern) {
    pattern.setTransform(new DOMMatrix().scale(0.5));
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  const vignette = ctx.createRadialGradient(
    WIDTH / 2,
    HEIGHT / 2,
    HEIGHT * 0.45,
    WIDTH / 2,
    HEIGHT / 2,
    WIDTH * 0.75,
  );
  vignette.addColorStop(0, 'rgb(0 0 0 / 0)');
  vignette.addColorStop(1, 'rgb(0 0 0 / 0.38)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // The stock's place: a ring to turn the waste back over.
  outline(ctx, slotX(STOCK), TOP);
  const cx = slotX(STOCK) + CARD_W / 2;
  const cy = TOP + CARD_H / 2;
  ctx.strokeStyle = 'rgb(255 255 255 / 0.26)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 17, -Math.PI * 0.35, Math.PI * 1.45);
  ctx.stroke();
  ctx.fillStyle = 'rgb(255 255 255 / 0.26)';
  const tipX = cx + Math.cos(-Math.PI * 0.35) * 17;
  const tipY = cy + Math.sin(-Math.PI * 0.35) * 17;
  ctx.beginPath();
  ctx.moveTo(tipX - 7, tipY - 5);
  ctx.lineTo(tipX + 6, tipY - 3);
  ctx.lineTo(tipX - 1, tipY + 8);
  ctx.fill();

  // Foundations, each marked with a faint ace.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let f = 0; f < 4; f++) {
    const x = slotX(FOUNDATION + f);
    outline(ctx, x, TOP);
    ctx.fillStyle = 'rgb(255 255 255 / 0.13)';
    ctx.font = "700 30px Georgia, 'Times New Roman', serif";
    ctx.fillText('A', x + CARD_W / 2, TOP + CARD_H / 2);
  }

  // Tableau places, marked for the kings that may fill them.
  for (let t = 0; t < 7; t++) {
    const x = slotX(TABLEAU + t);
    outline(ctx, x, TABLEAU_Y);
    ctx.fillStyle = 'rgb(255 255 255 / 0.1)';
    ctx.font = "700 26px Georgia, 'Times New Roman', serif";
    ctx.fillText('K', x + CARD_W / 2, TABLEAU_Y + CARD_H / 2);
  }
}

/** Stereo position of something at `x` on the table. */
const panAt = (x: number) => ((x + CARD_W / 2) / WIDTH - 0.5) * 1.2;

/** A pentatonic run up the foundation, one step per rank. */
const CHIME = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6', 'C7', 'D7', 'E7'].map(
  note,
);

/** The sounds of handling cards: slides, snaps, flips and chimes. */
export class TableSounds {
  constructor(private readonly sound: GameSound) {}

  /** A card slid across the felt and set down at `x`. */
  place(x: number, at = 0): void {
    const pan = panAt(x);
    this.sound.play([
      { wave: 'noise', freq: 2600, to: 900, at, dur: 0.07, gain: 0.16, attack: 0.012, pan },
      { wave: 'noise', freq: 5200, to: 3000, at: at + 0.055, dur: 0.025, gain: 0.12, pan },
    ]);
  }

  /** A card turned over. */
  flip(x: number, at = 0): void {
    const pan = panAt(x);
    this.sound.play([
      { wave: 'noise', freq: 6000, to: 2200, at, dur: 0.05, gain: 0.13, attack: 0.004, pan },
      { wave: 'triangle', freq: 1400, to: 700, at, dur: 0.03, gain: 0.03, pan },
    ]);
  }

  /** A card set on a foundation, pitched by its rank. */
  foundation(rank: number, x: number, at = 0): void {
    const pan = panAt(x);
    const freq = CHIME[rank - 1] ?? 1046;
    this.place(x, at);
    this.sound.play([
      { wave: 'sine', freq, at: at + 0.03, dur: 0.45, gain: 0.1, attack: 0.004, pan },
      { wave: 'sine', freq: freq * 2, at: at + 0.03, dur: 0.25, gain: 0.03, pan },
    ]);
  }

  /** The deck riffled, then `count` cards dealt out one after another. */
  deal(count: number, every: number, start: number): void {
    const tones = [
      { wave: 'noise' as const, freq: 3200, to: 1400, dur: 0.18, gain: 0.1, attack: 0.03 },
      { wave: 'noise' as const, freq: 3600, to: 1600, at: 0.12, dur: 0.16, gain: 0.08 },
    ];
    for (let i = 0; i < count; i++) {
      tones.push({
        wave: 'noise',
        freq: 3000,
        to: 1100,
        at: start + i * every + 0.12,
        dur: 0.05,
        gain: 0.1,
      });
    }
    this.sound.play(tones);
  }

  /** A move the rules don't allow. */
  invalid(): void {
    this.sound.play([
      { wave: 'triangle', freq: 190, to: 120, dur: 0.11, gain: 0.14 },
      { wave: 'noise', freq: 900, dur: 0.06, gain: 0.08 },
    ]);
  }

  /** Cards bouncing on the felt at the end. */
  bounce(x: number, strength: number): void {
    this.sound.play({
      wave: 'noise',
      freq: 700 + strength * 500,
      dur: 0.05,
      gain: 0.03 + strength * 0.05,
      pan: panAt(x),
    });
  }

  /** A little fanfare for a won game. */
  win(): void {
    const tones = ['C5', 'E5', 'G5', 'C6', 'E6'].map((name, i) => ({
      wave: 'triangle' as const,
      freq: note(name),
      at: i * 0.09,
      dur: 0.3,
      gain: 0.16,
    }));
    for (const name of ['C5', 'E5', 'G5', 'C6']) {
      tones.push({ wave: 'triangle', freq: note(name), at: 0.5, dur: 1.1, gain: 0.08 });
    }
    this.sound.play(tones);
  }
}
