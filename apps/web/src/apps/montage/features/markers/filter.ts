/** Which of a sequence's markers the Markers panel lists. */
import type { Marker, MarkerColor } from '../../shared/model/types';

/** Premiere's marker colours, in its order. */
export const MARKER_COLORS: readonly MarkerColor[] = [
  'green',
  'red',
  'purple',
  'orange',
  'yellow',
  'white',
  'blue',
  'cyan',
];

export const MARKER_TYPES: readonly [Marker['type'], string][] = [
  ['comment', 'Comment Marker'],
  ['chapter', 'Chapter Marker'],
  ['segmentation', 'Segmentation Marker'],
  ['web-link', 'Web Link'],
];

export interface MarkerFilter {
  /** The colours shown; empty shows them all. */
  colors: ReadonlySet<MarkerColor>;
  /** Words to find in the name or comment. */
  text: string;
}

export function filterMarkers(markers: readonly Marker[], filter: MarkerFilter): Marker[] {
  const words = filter.text.trim().toLowerCase();
  return markers.filter(
    (m) =>
      (filter.colors.size === 0 || filter.colors.has(m.color)) &&
      (!words || `${m.name}\n${m.comment}`.toLowerCase().includes(words)),
  );
}

/** The marker the playhead is on or inside, the latest if several are. */
export function markerAt(markers: readonly Marker[], frame: number): Marker | null {
  return (
    markers.findLast((m) => m.time <= frame && frame < m.time + Math.max(1, m.duration)) ?? null
  );
}
