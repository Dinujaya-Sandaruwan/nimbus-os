/** Label colours for project items and clips, as Premiere names them. */
import type { MarkerColor } from './types';

export const LABELS = {
  violet: { name: 'Violet', color: '#a990dd' },
  iris: { name: 'Iris', color: '#9b9bff' },
  caribbean: { name: 'Caribbean', color: '#1db6a6' },
  lavender: { name: 'Lavender', color: '#e384e3' },
  cerulean: { name: 'Cerulean', color: '#1e9bde' },
  forest: { name: 'Forest', color: '#8cc36b' },
  rose: { name: 'Rose', color: '#f36a93' },
  mango: { name: 'Mango', color: '#f2a93b' },
  purple: { name: 'Purple', color: '#9a52d6' },
  blue: { name: 'Blue', color: '#3a6fe0' },
  teal: { name: 'Teal', color: '#1f8b8e' },
  magenta: { name: 'Magenta', color: '#d23fa6' },
  tan: { name: 'Tan', color: '#c5a782' },
  green: { name: 'Green', color: '#3a9b3a' },
  brown: { name: 'Brown', color: '#8f5b35' },
  yellow: { name: 'Yellow', color: '#e4d84c' },
} as const;

export type LabelColor = keyof typeof LABELS;

/** The label each kind of item starts with. */
export const DEFAULT_LABELS = {
  bin: 'mango',
  video: 'iris',
  audio: 'forest',
  movie: 'violet',
  still: 'lavender',
  sequence: 'forest',
  generated: 'lavender',
} as const satisfies Record<string, LabelColor>;

export function labelColor(label: LabelColor): string {
  return LABELS[label].color;
}

/** Marker colours, as Premiere shows them. */
const MARKER_COLORS = {
  green: '#3cb043',
  red: '#e03c31',
  purple: '#9a52d6',
  orange: '#f28c28',
  yellow: '#e4d84c',
  white: '#f0f0f0',
  blue: '#3a6fe0',
  cyan: '#1db6c6',
} as const satisfies Record<MarkerColor, string>;

export function markerColor(color: MarkerColor): string {
  return MARKER_COLORS[color];
}
