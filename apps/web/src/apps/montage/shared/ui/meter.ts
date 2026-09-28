/**
 * The scale audio meters are drawn on, as in Premiere: 0 dBFS at the top,
 * a floor of -60 dB at the bottom, and a peak that holds for a moment
 * before falling back.
 */

export const METER_FLOOR = -60;

/** Marks down the side of a meter, in dB. */
export const METER_MARKS = [0, -6, -12, -18, -24, -30, -36, -42, -48, -54] as const;

/** Seconds a peak holds, and how fast it then falls, in dB a second. */
const HOLD = 1.5;
const FALL = 20;

/** How far up the meter `db` reaches, from 0 at the floor to 1 at 0 dBFS. */
export function meterFraction(db: number, floor = METER_FLOOR): number {
  if (!Number.isFinite(db) || db <= floor) return 0;
  return Math.min(1, (db - floor) / -floor);
}

export interface Peak {
  db: number;
  /** Seconds when it was set. */
  at: number;
}

/** The held peak after hearing `db` at `now` seconds. */
export function holdPeak(peak: Peak, db: number, now: number): Peak {
  if (db >= peak.db) return { db, at: now };
  const since = now - peak.at - HOLD;
  if (since <= 0) return peak;
  const fallen = Math.max(db, peak.db - since * FALL);
  return { db: fallen, at: now - HOLD };
}

/** Whether a level clips. */
export function clips(db: number): boolean {
  return db >= 0;
}
