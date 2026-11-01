export type Easing = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inCubic: (t: number) => t * t * t,
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  inOutQuint: (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
} satisfies Record<string, Easing>;

interface Tween {
  elapsed: number;
  delay: number;
  duration: number;
  easing: Easing;
  update: (t: number) => void;
  resolve: () => void;
}

export interface TweenOptions {
  duration: number;
  delay?: number;
  easing?: Easing;
  update: (t: number) => void;
}

/**
 * Frame-driven tweens. `tick` is fed from the render loop so animation time
 * pauses with it (hidden tabs) and never drifts from what is drawn.
 * `onStart` hears of every new tween, to wake a loop that is at rest.
 */
export function createTweens({ onStart }: { onStart?: () => void } = {}) {
  const active = new Set<Tween>();

  return {
    /** True while any tween is running or waiting out its delay. */
    get busy(): boolean {
      return active.size > 0;
    },
    run({ duration, delay = 0, easing = ease.inOutCubic, update }: TweenOptions): Promise<void> {
      onStart?.();
      return new Promise((resolve) => {
        active.add({
          elapsed: 0,
          delay,
          duration: Math.max(duration, 1e-4),
          easing,
          update,
          resolve,
        });
      });
    },
    tick(dt: number): void {
      for (const tween of active) {
        tween.elapsed += dt;
        const local = tween.elapsed - tween.delay;
        if (local < 0) continue;
        const t = Math.min(local / tween.duration, 1);
        tween.update(tween.easing(t));
        if (t >= 1) {
          active.delete(tween);
          tween.resolve();
        }
      }
    },
  };
}

export type Tweens = ReturnType<typeof createTweens>;

export function wait(tweens: Tweens, seconds: number): Promise<void> {
  return tweens.run({ duration: seconds, update: () => undefined, easing: ease.linear });
}
