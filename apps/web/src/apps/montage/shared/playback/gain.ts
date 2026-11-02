/** Decibels and linear gain; -96 dB and below is silence. */

export function dbToGain(db: number): number {
  return db <= -96 ? 0 : 10 ** (db / 20);
}

export function gainToDb(gain: number): number {
  return gain <= 1e-5 ? -Infinity : 20 * Math.log10(gain);
}
