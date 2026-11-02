/**
 * The timeline's rows, top to bottom: video tracks from the highest down
 * to V1, a divider, then audio from A1 down.
 */
import type { Id, Sequence, Track } from '../../shared/model/types';

/** Height of the bar between video and audio tracks. */
export const DIVIDER = 6;
export const MIN_TRACK_HEIGHT = 24;
export const MAX_TRACK_HEIGHT = 240;

export interface Row {
  track: Track;
  top: number;
}

export interface RowLayout {
  rows: Row[];
  /** Where the divider starts. */
  divider: number;
  height: number;
}

export function trackRows(sequence: Sequence): RowLayout {
  const rows: Row[] = [];
  let top = 0;
  for (const track of [...sequence.videoTracks].reverse()) {
    rows.push({ track, top });
    top += track.height;
  }
  const divider = top;
  top += DIVIDER;
  for (const track of sequence.audioTracks) {
    rows.push({ track, top });
    top += track.height;
  }
  return { rows, divider, height: top };
}

/** The row at `y`, or the nearest row of the same kind past either end. */
export function rowAt(layout: RowLayout, y: number): number {
  const index = layout.rows.findIndex((row) => y < row.top + row.track.height);
  if (index < 0) return layout.rows.length - 1;
  const row = layout.rows[index];
  // In the divider: the last video row.
  if (row && y < row.top) return index - 1;
  return index;
}

/** Tracks whose rows `y1`..`y2` crosses, for a marquee. */
export function tracksBetween(layout: RowLayout, y1: number, y2: number): Set<Id> {
  const [top, bottom] = y1 < y2 ? [y1, y2] : [y2, y1];
  return new Set(
    layout.rows
      .filter((row) => row.top < bottom && row.top + row.track.height > top)
      .map((row) => row.track.id),
  );
}
