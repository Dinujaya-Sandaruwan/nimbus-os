import type { Light } from 'three';

import type { DaylightCycle } from '@/intro/features/daylight';
import { EVENING } from '@/intro/shared/render/daylight';
import type { LightSet, LightSets } from '@/intro/shared/render/lightSets';

/** Levels between night (0) and day (1) the lights are sampled at; every kink in their curves falls on one. */
const SAMPLES = 40;
/** Brighter than this, a light counts as on. */
const DARK = 1e-6;
const LEVEL = { night: 0, evening: EVENING, day: 1 } as const;

interface PlanOptions {
  sets: LightSets;
  daylight: DaylightCycle;
  /** Sets every light for a level of daylight, 0 (night) to 1 (day). */
  applyDaylight: (t: number) => void;
  /** Lights that are dark until the PC is switched on, whatever the time of day. */
  powerLights: readonly Light[];
  isPoweredOn: () => boolean;
  /** Asks for a frame: a move held for its lights can go on. */
  wake: () => void;
}

/**
 * Which lights the room draws with. At rest that is the lights the time of
 * day leaves on (by day, 5 of the 17); while the light moves, every light
 * that is on anywhere between where it started and where it is going, so
 * nothing comes on mid-fade; the PC's own lights join once it is switched
 * on. Which lights are on at a level is read once, by setting the daylight
 * at every sample level and seeing which lights are above zero.
 */
export function planLights({
  sets,
  daylight,
  applyDaylight,
  powerLights,
  isPoweredOn,
  wake,
}: PlanOptions) {
  const power = new Set(powerLights);
  const lit: Light[][] = [];
  for (let k = 0; k <= SAMPLES; k++) {
    applyDaylight(k / SAMPLES);
    lit.push(sets.lights.filter((light) => !power.has(light) && light.intensity > DARK));
  }
  applyDaylight(daylight.level);

  // The same lights give back the same set, so the sets can tell what is already shown.
  const made = new Map<string, LightSet>();
  /** Lights on anywhere between two levels, with the PC's if it is on. */
  const between = (low: number, high: number, poweredOn: boolean): LightSet => {
    const set = new Set<Light>();
    const from = Math.max(0, Math.floor(low * SAMPLES));
    const to = Math.min(SAMPLES, Math.ceil(high * SAMPLES));
    for (let k = from; k <= to; k++) lit[k]?.forEach((light) => set.add(light));
    if (poweredOn) powerLights.forEach((light) => set.add(light));
    const key = sets.lights.map((light) => (set.has(light) ? 1 : 0)).join('');
    const known = made.get(key);
    if (known) return known;
    made.set(key, set);
    return set;
  };

  /** Where the light last rested, the start of a move. */
  let rested = daylight.level;
  /** The levels the light has passed through since it set off. */
  let low = rested;
  let high = rested;
  let moving = false;
  /** The set a held move waits for; the room is woken once, when it is compiled. */
  let awaited: LightSet | null = null;

  /** The lights to draw now, with the range of a move widened to cover where it is. */
  const wanted = (): LightSet => {
    const level = daylight.level;
    const poweredOn = isPoweredOn();
    if (!daylight.moving) {
      if (moving || level !== rested) {
        // A new resting place: get its powered-on set ready, for the button.
        void sets.prepare(between(level, level, true));
      }
      moving = false;
      rested = low = high = level;
      return between(level, level, poweredOn);
    }
    if (!moving) {
      moving = true;
      low = high = rested;
    }
    const target = LEVEL[daylight.timeOfDay];
    low = Math.min(low, level, target);
    high = Math.max(high, level, target);
    return between(low, high, poweredOn);
  };

  return {
    /** The lights for right now, which warm-up compiles first. */
    wanted,

    /**
     * Whether the daylight may move on this frame. A move waits, holding its
     * first frame, until the lights it passes through are compiled, rather
     * than draw without some of them or stall on compiling them. Meanwhile
     * the room need not redraw the same picture; `wake` restarts it.
     */
    canMove(): boolean {
      if (!daylight.moving) return true;
      const target = LEVEL[daylight.timeOfDay];
      const level = daylight.level;
      const start = moving ? low : rested;
      const end = moving ? high : rested;
      const set = between(
        Math.min(start, level, target),
        Math.max(end, level, target),
        isPoweredOn(),
      );
      if (sets.canShow(set)) return true;
      if (awaited !== set) {
        awaited = set;
        void sets.prepare(set, true).then(() => {
          if (awaited === set) awaited = null;
          wake();
        });
      }
      return false;
    },

    /** Shows the lights for this frame; call after the daylight has moved. */
    update(): void {
      sets.show(wanted());
    },

    /**
     * Queues, in the background, every set the visitor can reach: the one a
     * move between any two times of day uses (it holds the evening's), this
     * time's with the PC on, and, unless `all` is false, the other resting
     * times. Left out, those compile when first wanted, the move's set
     * standing in meanwhile: a weak device is spared a few hundred programs.
     */
    prepareAhead(all = true): void {
      const level = daylight.level;
      void sets.prepare(between(0, 1, false));
      void sets.prepare(between(level, level, true));
      if (!all) return;
      for (const time of [LEVEL.night, LEVEL.evening, LEVEL.day]) {
        void sets.prepare(between(time, time, false));
      }
    },

    /** Shows the resting lights for `level`, once they are compiled; for the bench. */
    async rest(level: number): Promise<void> {
      const set = between(level, level, false);
      await sets.prepare(set, true);
      sets.show(set);
    },
  };
}

export type LightPlan = ReturnType<typeof planLights>;
