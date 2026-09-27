/**
 * The celebration after a win: cards leap off the foundations one after
 * another and bounce away across the table, each leaving a trail of
 * copies of itself behind.
 */
import { rand, type Layer } from '../engine';
import { CARD_H, CARD_W, type CardArt } from './cards';
import { FOUNDATION } from './rules';
import { HEIGHT, TOP, WIDTH, slotX, type TableSounds } from './table';

const GRAVITY = 1500;
const FLOOR = HEIGHT - CARD_H;
/** Seconds between cards leaving, and how many fly at once. */
const EVERY = 0.45;
const MAX_FLYING = 4;

interface Bouncer {
  card: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export class Cascade {
  /** Cards still on each foundation. */
  private readonly left = [13, 13, 13, 13];
  private launched = 0;
  private timer = 0.35;
  private flying: Bouncer[] = [];
  /** Copies to leave on the trail: card, x, y, … */
  private stamps: number[] = [];
  private tick = 0;
  private trail: HTMLCanvasElement | null = null;
  private scale = 0;
  done = false;

  constructor(
    private readonly foundations: readonly (readonly number[])[],
    private readonly art: CardArt,
    private readonly felt: Layer,
    private readonly sounds: TableSounds,
  ) {}

  update(dt: number): void {
    if (this.done) return;
    this.timer -= dt;
    if (this.timer <= 0 && this.launched < 52 && this.flying.length < MAX_FLYING) {
      this.launch();
      this.timer = EVERY;
    }
    const stamp = this.tick++ % 2 === 0;
    let kept = 0;
    for (const card of this.flying) {
      card.vy += GRAVITY * dt;
      card.x += card.vx * dt;
      card.y += card.vy * dt;
      if (card.y > FLOOR) {
        card.y = FLOOR;
        if (card.vy > 0) {
          if (card.vy > 260) this.sounds.bounce(card.x, Math.min(1, card.vy / 1400));
          card.vy = -card.vy * rand(0.7, 0.82);
        }
      }
      if (card.x < -CARD_W || card.x > WIDTH) continue;
      if (stamp) this.stamps.push(card.card, card.x, card.y);
      this.flying[kept++] = card;
    }
    this.flying.length = kept;
    if (this.launched === 52 && kept === 0) this.done = true;
  }

  private launch(): void {
    const f = this.launched % 4;
    const count = this.left[f] ?? 0;
    const card = this.foundations[f]?.[count - 1];
    this.launched++;
    if (card === undefined) return;
    this.left[f] = count - 1;
    const leftward = Math.random() < 0.7;
    this.flying.push({
      card,
      x: slotX(FOUNDATION + f),
      y: TOP,
      vx: rand(130, 340) * (leftward ? -1 : 1),
      vy: rand(-380, -40),
    });
  }

  /** Ends it early; the trails stay on the table. */
  stop(): void {
    this.done = true;
    this.flying.length = 0;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const transform = ctx.getTransform();
    const scale = Math.hypot(transform.a, transform.b);
    // A resized table starts the trails afresh.
    if (!this.trail || Math.abs(scale - this.scale) > 0.001) {
      this.scale = scale;
      this.trail ??= document.createElement('canvas');
      this.trail.width = Math.ceil(WIDTH * scale);
      this.trail.height = Math.ceil(HEIGHT * scale);
      const layer = this.trail.getContext('2d');
      if (layer) {
        layer.setTransform(scale, 0, 0, scale, 0, 0);
        this.felt.draw(layer);
      }
    }
    if (this.stamps.length > 0) {
      const layer = this.trail.getContext('2d');
      if (layer) {
        for (let i = 0; i + 2 < this.stamps.length; i += 3) {
          this.art.draw(
            layer,
            this.stamps[i] ?? 0,
            true,
            this.stamps[i + 1] ?? 0,
            this.stamps[i + 2] ?? 0,
          );
        }
      }
      this.stamps.length = 0;
    }
    ctx.drawImage(this.trail, 0, 0, WIDTH, HEIGHT);

    for (let f = 0; f < 4; f++) {
      const count = this.left[f] ?? 0;
      const card = this.foundations[f]?.[count - 1];
      if (card !== undefined) this.art.draw(ctx, card, true, slotX(FOUNDATION + f), TOP);
    }
    for (const card of this.flying) this.art.draw(ctx, card.card, true, card.x, card.y);
  }
}
