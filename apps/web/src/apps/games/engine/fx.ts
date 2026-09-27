/**
 * Effects the action games share: particle bursts, floating score text,
 * screen shake, and a layer that caches a static picture (a background)
 * at the canvas's resolution.
 */

export const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
export const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)] as T;
export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
export const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  ttl: number;
  size: number;
  color: string;
}

export interface BurstOptions {
  count: number;
  /** Speed range in units per second. */
  speed: [number, number];
  color: string | readonly string[];
  /** Size range in units. */
  size?: [number, number];
  /** Lifetime range in seconds. */
  life?: [number, number];
  /** Direction in radians and the spread around it (default all round). */
  angle?: number;
  spread?: number;
  /** Extra velocity every particle inherits, e.g. the thing that burst. */
  vx?: number;
  vy?: number;
}

/**
 * A pool of short-lived sparks. They fade and shrink out, fall with
 * `gravity` and slow with `drag`; past `max`, the oldest make way.
 */
export class Particles {
  private list: Particle[] = [];

  constructor(
    private readonly options: {
      gravity?: number;
      drag?: number;
      max?: number;
      glow?: boolean;
    } = {},
  ) {}

  get count(): number {
    return this.list.length;
  }

  burst(x: number, y: number, burst: BurstOptions): void {
    const { angle = 0, spread = Math.PI * 2, size = [1.5, 3.5], life = [0.4, 0.9] } = burst;
    for (let i = 0; i < burst.count; i++) {
      const direction = angle + (Math.random() - 0.5) * spread;
      const speed = rand(...burst.speed);
      const ttl = rand(...life);
      this.list.push({
        x,
        y,
        vx: Math.cos(direction) * speed + (burst.vx ?? 0),
        vy: Math.sin(direction) * speed + (burst.vy ?? 0),
        life: ttl,
        ttl,
        size: rand(...size),
        color: typeof burst.color === 'string' ? burst.color : pick(burst.color),
      });
    }
    const max = this.options.max ?? 800;
    if (this.list.length > max) this.list.splice(0, this.list.length - max);
  }

  update(dt: number): void {
    const gravity = this.options.gravity ?? 0;
    const drag = Math.exp(-(this.options.drag ?? 0) * dt);
    let kept = 0;
    for (const p of this.list) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vx *= drag;
      p.vy = p.vy * drag + gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.list[kept++] = p;
    }
    this.list.length = kept;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.list.length === 0) return;
    ctx.save();
    if (this.options.glow) ctx.globalCompositeOperation = 'lighter';
    for (const p of this.list) {
      const t = p.life / p.ttl;
      const size = p.size * (0.4 + 0.6 * t);
      ctx.globalAlpha = Math.min(1, t * 1.6);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.restore();
  }

  clear(): void {
    this.list.length = 0;
  }
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

/** Score text that rises from where it was earned and fades. */
export class FloatingText {
  private list: Floater[] = [];

  constructor(
    private readonly font = '700 14px system-ui, sans-serif',
    private readonly ttl = 0.9,
  ) {}

  add(x: number, y: number, text: string, color = '#fff'): void {
    this.list.push({ x, y, text, color, life: this.ttl });
  }

  update(dt: number): void {
    for (const f of this.list) {
      f.life -= dt;
      f.y -= 28 * dt;
    }
    this.list = this.list.filter((f) => f.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.list.length === 0) return;
    ctx.save();
    ctx.font = this.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgb(0 0 0 / 0.55)';
    for (const f of this.list) {
      ctx.globalAlpha = Math.min(1, (f.life / this.ttl) * 2);
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  clear(): void {
    this.list.length = 0;
  }
}

/** A camera shake that dies away; `apply` offsets the drawing. */
export class Shake {
  private strength = 0;

  /** Starts a shake of up to `amount` units, keeping a stronger one going. */
  add(amount: number): void {
    this.strength = Math.max(this.strength, amount);
  }

  update(dt: number): void {
    this.strength = Math.max(0, this.strength - this.strength * 8 * dt - 2 * dt);
  }

  apply(ctx: CanvasRenderingContext2D): void {
    if (this.strength < 0.05) return;
    ctx.translate(rand(-1, 1) * this.strength, rand(-1, 1) * this.strength);
  }

  reset(): void {
    this.strength = 0;
  }
}

/**
 * A picture painted once and then copied each frame, e.g. a background
 * with gradients and texture. It is painted at the canvas's resolution,
 * and again only when that changes (the window resized) or it is
 * invalidated.
 */
export class Layer {
  private canvas: HTMLCanvasElement | null = null;
  private scale = 0;

  constructor(
    private readonly width: number,
    private readonly height: number,
    private readonly paint: (ctx: CanvasRenderingContext2D) => void,
  ) {}

  draw(ctx: CanvasRenderingContext2D, x = 0, y = 0): void {
    const transform = ctx.getTransform();
    const scale = Math.hypot(transform.a, transform.b);
    if (!this.canvas || Math.abs(scale - this.scale) > 0.001) {
      this.scale = scale;
      this.canvas ??= document.createElement('canvas');
      this.canvas.width = Math.max(1, Math.ceil(this.width * scale));
      this.canvas.height = Math.max(1, Math.ceil(this.height * scale));
      const layer = this.canvas.getContext('2d');
      if (!layer) return;
      layer.setTransform(scale, 0, 0, scale, 0, 0);
      this.paint(layer);
    }
    ctx.drawImage(this.canvas, x, y, this.width, this.height);
  }

  invalidate(): void {
    this.scale = 0;
  }
}
