/**
 * An audio fader's travel: gain rises with the cube of the position, so
 * the bottom of the throw is fine control over quiet levels and 0 dB sits
 * about four fifths of the way up, as on a mixing desk. The top is +6 dB;
 * the bottom is silence, stored as -96 dB.
 */

export const FADER_MAX = 6;
export const SILENT = -96;

/** dB at `position` (0 at the bottom, 1 at the top). */
export function faderDb(position: number): number {
  if (position <= 0) return SILENT;
  const db = FADER_MAX + 60 * Math.log10(Math.min(1, position));
  return Math.max(SILENT, Math.round(db * 10) / 10);
}

/** Where `db` sits on the fader, 0 to 1. */
export function faderPosition(db: number): number {
  if (db <= SILENT) return 0;
  return Math.min(1, 10 ** ((db - FADER_MAX) / 60));
}

/** A level as a mixer shows it: `+3.0`, `0.0`, `-12.5` or `-∞`. */
export function formatDb(db: number): string {
  if (db <= SILENT) return '-∞';
  const text = db.toFixed(1);
  return db > 0 ? `+${text}` : text === '-0.0' ? '0.0' : text;
}

/** Reads a typed level, allowing `-inf`; null if it isn't one. */
export function parseDb(text: string): number | null {
  const trimmed = text.trim().toLowerCase();
  if (trimmed === '-inf' || trimmed === '-∞') return SILENT;
  const value = Number.parseFloat(trimmed);
  if (!Number.isFinite(value)) return null;
  return Math.max(SILENT, Math.min(FADER_MAX + 9, value));
}

/** A pan as a mixer shows it: `L40`, `0` or `R100`. */
export function panLabel(pan: number): string {
  const amount = Math.round(Math.abs(pan) * 100);
  if (!amount) return '0';
  return `${pan < 0 ? 'L' : 'R'}${String(amount)}`;
}
