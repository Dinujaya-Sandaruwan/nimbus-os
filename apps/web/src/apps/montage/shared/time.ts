/**
 * Time in Montage. Sequences count whole frames at their frame rate; media
 * is addressed in seconds. Timecode is SMPTE HH:MM:SS:FF, with drop-frame
 * (HH;MM;SS;FF) for the NTSC rates 29.97 and 59.94.
 */

/** A frame rate as a ratio, e.g. 30000/1001 for 29.97 fps. */
export interface FrameRate {
  num: number;
  den: number;
}

export const FRAME_RATES: { label: string; rate: FrameRate }[] = [
  { label: '23.976', rate: { num: 24000, den: 1001 } },
  { label: '24', rate: { num: 24, den: 1 } },
  { label: '25', rate: { num: 25, den: 1 } },
  { label: '29.97', rate: { num: 30000, den: 1001 } },
  { label: '30', rate: { num: 30, den: 1 } },
  { label: '50', rate: { num: 50, den: 1 } },
  { label: '59.94', rate: { num: 60000, den: 1001 } },
  { label: '60', rate: { num: 60, den: 1 } },
];

export function fps(rate: FrameRate): number {
  return rate.num / rate.den;
}

export function frameRateLabel(rate: FrameRate): string {
  const known = FRAME_RATES.find((r) => r.rate.num * rate.den === rate.num * r.rate.den);
  if (known) return known.label;
  return String(Math.round(fps(rate) * 1000) / 1000);
}

/** The closest standard rate to a measured one, e.g. 29.969 → 29.97. */
export function nearestFrameRate(value: number): FrameRate {
  let best = FRAME_RATES[4]?.rate ?? { num: 30, den: 1 };
  let error = Infinity;
  for (const { rate } of FRAME_RATES) {
    const e = Math.abs(fps(rate) - value);
    if (e < error) {
      error = e;
      best = rate;
    }
  }
  return error < 0.05 ? best : { num: Math.round(value * 1000), den: 1000 };
}

export function framesToSeconds(frames: number, rate: FrameRate): number {
  return (frames * rate.den) / rate.num;
}

/** The frame showing at `seconds` (the one that started at or before it). */
export function secondsToFrames(seconds: number, rate: FrameRate): number {
  return Math.floor((seconds * rate.num) / rate.den + 1e-6);
}

/** The frame nearest to `seconds`. */
export function roundToFrames(seconds: number, rate: FrameRate): number {
  return Math.round((seconds * rate.num) / rate.den);
}

/** Whether timecode for this rate drops frame numbers (29.97, 59.94). */
export function isDropFrame(rate: FrameRate): boolean {
  return rate.den === 1001 && (rate.num === 30000 || rate.num === 60000);
}

function nominal(rate: FrameRate): number {
  return Math.round(fps(rate));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Frame count → "HH:MM:SS:FF" (or "HH;MM;SS;FF" for drop-frame rates). */
export function formatTimecode(frames: number, rate: FrameRate): string {
  const negative = frames < 0;
  let f = Math.abs(Math.round(frames));
  const base = nominal(rate);
  const drop = isDropFrame(rate);
  if (drop) {
    const dropped = base === 60 ? 4 : 2;
    const perTenMinutes = Math.round(fps(rate) * 600);
    const perMinute = base * 60 - dropped;
    const tens = Math.floor(f / perTenMinutes);
    const rest = f % perTenMinutes;
    f += dropped * 9 * tens;
    if (rest > dropped) f += dropped * Math.floor((rest - dropped) / perMinute);
  }
  const ff = f % base;
  const totalSeconds = Math.floor(f / base);
  const ss = totalSeconds % 60;
  const mm = Math.floor(totalSeconds / 60) % 60;
  const hh = Math.floor(totalSeconds / 3600);
  const sep = drop ? ';' : ':';
  return `${negative ? '-' : ''}${pad(hh)}${sep}${pad(mm)}${sep}${pad(ss)}${sep}${pad(ff)}`;
}

/** "HH:MM:SS:FF" fields → frame count, undoing drop-frame numbering. */
function timecodeToFrames(fields: number[], rate: FrameRate): number {
  const [hh = 0, mm = 0, ss = 0, ff = 0] = fields;
  const base = nominal(rate);
  let frames = ((hh * 60 + mm) * 60 + ss) * base + ff;
  if (isDropFrame(rate)) {
    const dropped = base === 60 ? 4 : 2;
    const minutes = hh * 60 + mm;
    frames -= dropped * (minutes - Math.floor(minutes / 10));
  }
  return frames;
}

/**
 * Reads timecode typed by the user. Accepts full timecode ("00:01:02:03"),
 * shorter forms filled from the right ("1:02:03" is 1 min 2 s 3 frames),
 * digits alone as packed timecode ("10203" is the same), and "+n" / "-n"
 * to move by frames from `from`. Returns null if unreadable.
 */
export function parseTimecode(text: string, rate: FrameRate, from = 0): number | null {
  const input = text.trim();
  if (!input) return null;
  const relative = /^([+-])\s*(\d+)$/.exec(input);
  if (relative) {
    const amount = Number(relative[2]);
    return Math.max(0, from + (relative[1] === '-' ? -amount : amount));
  }
  let fields: number[];
  if (/^\d+$/.test(input)) {
    // Packed digits: right to left pairs are frames, seconds, minutes, hours.
    const digits = input.padStart(8, '0').slice(-8);
    fields = [0, 2, 4, 6].map((i) => Number(digits.slice(i, i + 2)));
  } else if (/^\d+([:;.]\d+){1,3}$/.test(input)) {
    const parts = input.split(/[:;.]/).map(Number);
    fields = [...new Array<number>(4 - parts.length).fill(0), ...parts];
  } else {
    return null;
  }
  return Math.max(0, timecodeToFrames(fields, rate));
}

/** Seconds → "m:ss" or "h:mm:ss", for durations in lists. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
