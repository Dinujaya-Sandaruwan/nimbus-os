/** Reads a .lrc file sitting beside a song. Nothing here ever fetches lyrics. */

export interface LyricLine {
  /** Seconds into the song; null when the file has no timing. */
  time: number | null;
  text: string;
}

export interface Lyrics {
  timed: boolean;
  lines: LyricLine[];
}

const STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const METADATA = /^\[[a-z#]+:.*\]$/i;

function seconds(minutes: string, whole: string, fraction: string | undefined): number {
  // ".5", ".50" and ".500" all mean half a second.
  const part = fraction ? Number(fraction) / 10 ** fraction.length : 0;
  return Number(minutes) * 60 + Number(whole) + part;
}

/** A line can carry several stamps, for a chorus that comes back. */
export function parseLrc(source: string): Lyrics {
  const timed: LyricLine[] = [];
  const plain: LyricLine[] = [];
  let offset = 0;
  for (const raw of source.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    const stamps = [...line.matchAll(STAMP)];
    if (stamps.length) {
      const text = line.replace(STAMP, '').trim();
      for (const [, minutes, whole, fraction] of stamps) {
        timed.push({ time: seconds(minutes!, whole!, fraction), text });
      }
      continue;
    }
    if (METADATA.test(line)) {
      const shift = /^\[offset:\s*([+-]?\d+)\]$/i.exec(line);
      if (shift) offset = Number(shift[1]) / 1000;
      continue;
    }
    plain.push({ time: null, text: line });
  }
  if (timed.length) {
    return {
      timed: true,
      lines: timed
        .map((line) => ({ ...line, time: Math.max(0, (line.time ?? 0) + offset) }))
        .sort((a, b) => a.time - b.time),
    };
  }
  while (plain.length && !plain[0]!.text) plain.shift();
  while (plain.length && !plain[plain.length - 1]!.text) plain.pop();
  return { timed: false, lines: plain };
}

/** Which line is being sung at a time, or -1 before the first. */
export function activeLine(lines: LyricLine[], time: number): number {
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if ((lines[middle]?.time ?? 0) <= time) {
      found = middle;
      low = middle + 1;
    } else high = middle - 1;
  }
  return found;
}

/** Where the lyrics of a song would be: same name, .lrc. Streams have none. */
export function lrcPath(path: string): string | null {
  if (path.startsWith('youtube:')) return null;
  const replaced = path.replace(/\.[^./]+$/, '.lrc');
  return replaced === path ? null : replaced;
}
