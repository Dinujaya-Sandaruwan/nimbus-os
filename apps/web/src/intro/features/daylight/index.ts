import { EVENING, type TimeOfDay } from '@/intro/shared/render/daylight';

export type { TimeOfDay };

/** How long the room takes to move to another time of day, in seconds. */
const TRANSITION = 1.6;
/** How often the room looks at the clock to follow the visitor's time, in seconds. */
const CLOCK_CHECK = 20;
/** Local times (hours) where each part of the day starts. */
const DAY_FROM = 6.5;
const EVENING_FROM = 17;
const NIGHT_FROM = 19;

const LEVEL: Record<TimeOfDay, number> = { night: 0, evening: EVENING, day: 1 };
/** What the toggle moves to next, in the order the day goes. */
const NEXT: Record<TimeOfDay, TimeOfDay> = { day: 'evening', evening: 'night', night: 'day' };

/** Day, evening or night for a moment on the visitor's clock. */
export function timeOfDayAt(now: Date): TimeOfDay {
  const hour = now.getHours() + now.getMinutes() / 60;
  if (hour >= DAY_FROM && hour < EVENING_FROM) return 'day';
  if (hour >= EVENING_FROM && hour < NIGHT_FROM) return 'evening';
  return 'night';
}

/** `?time=day`, `?time=evening` or `?time=night` pins the room to one time, for testing. */
export function pinnedTimeOfDay(search = window.location.search): TimeOfDay | null {
  const asked = new URLSearchParams(search).get('time');
  return asked === 'day' || asked === 'evening' || asked === 'night' ? asked : null;
}

export function nextTimeOfDay(time: TimeOfDay): TimeOfDay {
  return NEXT[time];
}

/** An hour that reads as each part of the day on a wall clock. */
const SHOWN_HOUR: Record<TimeOfDay, number> = { day: 12, evening: 18, night: 23 };

/**
 * What the wall clock should read while the room shows `time`: the real time
 * when that is the part of the day it is, otherwise an hour in the middle of
 * the part shown, keeping the real minutes and seconds so the hands still
 * move. A pinned or toggled noon then never shows a quarter past six.
 */
export function wallClockTime(time: TimeOfDay, now: Date): Date {
  if (timeOfDayAt(now) === time) return now;
  const shown = new Date(now);
  shown.setHours(SHOWN_HOUR[time]);
  return shown;
}

/**
 * Night, evening and day for the room. It follows the visitor's clock,
 * easing to the next part of the day as it comes round. A pick from the
 * toggle holds until the clock moves on to another part of the day, and
 * then the room follows the clock again. `apply` gets 0 (night) to 1 (day)
 * every frame while the light moves.
 */
export function createDaylightCycle(
  apply: (t: number) => void,
  { clock = () => new Date(), pinned = pinnedTimeOfDay() } = {},
) {
  let target: TimeOfDay = pinned ?? timeOfDayAt(clock());
  /** The clock's part of the day when the visitor last picked one, while their pick holds. */
  let heldFrom: TimeOfDay | null = null;
  let level = LEVEL[target];
  let from = level;
  let elapsed = TRANSITION;
  /** When the room last looked at the clock, in clock milliseconds. */
  let checked = clock().getTime();
  let finish: (() => void) | null = null;
  const listeners = new Set<(time: TimeOfDay) => void>();
  apply(level);

  const moveTo = (time: TimeOfDay): void => {
    if (time === target && elapsed >= TRANSITION) return;
    const changed = time !== target;
    target = time;
    if (changed) listeners.forEach((listener) => listener(time));
    from = level;
    elapsed = 0;
  };

  return {
    /** The time of day the room is at, or on its way to. */
    get timeOfDay(): TimeOfDay {
      return target;
    },
    /** The light right now, 0 (night) to 1 (day). */
    get level(): number {
      return level;
    },
    get moving(): boolean {
      return elapsed < TRANSITION;
    },
    /** Calls back whenever the room sets off for another time of day. */
    onChange(listener: (time: TimeOfDay) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Moves on to the next time of day; resolves once the light has settled. */
    next(): Promise<void> {
      if (finish) return Promise.resolve();
      heldFrom = timeOfDayAt(clock());
      moveTo(NEXT[target]);
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
    update(dt: number): void {
      // By the clock rather than summed frame times: a room at rest draws
      // only now and then, so frame times add up to far less than real time.
      const time = clock();
      if (!pinned && time.getTime() - checked >= CLOCK_CHECK * 1000 && elapsed >= TRANSITION) {
        checked = time.getTime();
        const now = timeOfDayAt(time);
        if (heldFrom !== null && now !== heldFrom) heldFrom = null;
        if (heldFrom === null) moveTo(now);
      }
      if (elapsed >= TRANSITION) return;
      elapsed = Math.min(TRANSITION, elapsed + dt);
      level = from + (LEVEL[target] - from) * smoothstep(elapsed / TRANSITION);
      apply(level);
      if (elapsed >= TRANSITION) {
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
