/** How long the room takes to go from night to day or back, in seconds. */
const TRANSITION = 1.6;
/** Local hours counted as daytime when the page opens. */
const DAY_FROM = 7;
const DAY_UNTIL = 19;

/**
 * Night or day for the first look at the room: `?time=day` or `?time=night`
 * if given, otherwise the visitor's own clock.
 */
export function initialDaylight(now = new Date(), search = window.location.search): 0 | 1 {
  const asked = new URLSearchParams(search).get('time');
  if (asked === 'day') return 1;
  if (asked === 'night') return 0;
  const hour = now.getHours();
  return hour >= DAY_FROM && hour < DAY_UNTIL ? 1 : 0;
}

/**
 * Night and day for the room: holds where the light is between the two
 * (0 night, 1 day), eases towards the other one on `toggle` and calls
 * `apply` every frame while it moves.
 */
export function createDaylightCycle(initial: 0 | 1, apply: (t: number) => void) {
  let target: 0 | 1 = initial;
  let progress: number = initial;
  let finish: (() => void) | null = null;
  apply(initial);

  return {
    /** Whether the room is heading for (or at) day. */
    get isDay(): boolean {
      return target === 1;
    },
    get moving(): boolean {
      return finish !== null;
    },
    /** Starts the change to the other time of day; resolves once it is complete. */
    toggle(): Promise<void> {
      if (finish) return Promise.resolve();
      target = target === 1 ? 0 : 1;
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
    update(dt: number): void {
      if (progress === target) return;
      const step = dt / TRANSITION;
      progress = target === 1 ? Math.min(1, progress + step) : Math.max(0, progress - step);
      apply(smoothstep(progress));
      if (progress === target) {
        const done = finish;
        finish = null;
        done?.();
      }
    },
  };
}

function smoothstep(x: number): number {
  return x * x * (3 - 2 * x);
}

export type DaylightCycle = ReturnType<typeof createDaylightCycle>;
