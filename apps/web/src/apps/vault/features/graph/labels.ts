/**
 * Which names a frame of the graph can show. A hub can have dozens of neighbours, and a
 * name for each is a pile nobody can read, so a few are chosen and none may overlap
 * another, or the filter box and the key that sit on top of the graph.
 */

import type { GraphNode } from './simulation';

/** How many of a hovered note's neighbours get a name: its best-connected ones. */
const NAMED_NEIGHBOURS = 12;
/** Beyond this many names on screen the rest wouldn't be read anyway. */
const MOST_LABELS = 150;
const LONGEST_LABEL = 34;
export const LABEL_PX = 12;
const LABEL_HEIGHT = 15;
/** Between a note and its name. */
const LABEL_OFFSET = 4;
/** Room kept between one name and the next. */
const LABEL_GAP = 3;

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const grown = ({ left, top, right, bottom }: Rect, by: number): Rect => ({
  left: left - by,
  top: top - by,
  right: right + by,
  bottom: bottom + by,
});

export const shortened = (label: string) =>
  label.length > LONGEST_LABEL ? `${label.slice(0, LONGEST_LABEL - 1)}…` : label;

/** A name that would like to be shown, most wanted first. */
export interface LabelWish<T> {
  item: T;
  /** The middle of the name across, in pixels. */
  x: number;
  /** Where its top goes under the note, and failing that, its bottom above the note. */
  below: number;
  above: number;
  width: number;
  /** Kept whole on the canvas by sliding along, for names that were asked for by name. */
  keepInside: boolean;
}

export interface PlacedLabel<T> {
  item: T;
  left: number;
  top: number;
}

/**
 * Goes through the names in order and shows each where it fits, under its note or else
 * above. One that fits in neither place waits until something moves.
 */
export function placeLabels<T>(
  wishes: readonly LabelWish<T>[],
  size: { width: number; height: number },
  blocked: readonly Rect[],
): PlacedLabel<T>[] {
  const placed: PlacedLabel<T>[] = [];
  const taken: Rect[] = [];
  const canvas: Rect = { left: 0, top: 0, right: size.width, bottom: size.height };
  for (const { item, x, below, above, width, keepInside } of wishes) {
    if (placed.length >= MOST_LABELS) break;
    const middle = keepInside ? Math.max(width / 2, Math.min(size.width - width / 2, x)) : x;
    const left = middle - width / 2;
    for (const top of [below, above - LABEL_HEIGHT]) {
      const box: Rect = { left, top, right: left + width, bottom: top + LABEL_HEIGHT };
      if (!overlaps(box, canvas)) continue;
      if (blocked.some((rect) => overlaps(box, rect))) continue;
      if (taken.some((rect) => overlaps(box, rect))) continue;
      placed.push({ item, left, top });
      taken.push(grown(box, LABEL_GAP));
      break;
    }
  }
  return placed;
}

/** The note `near` was gathered around, and those of its neighbours worth naming. */
export function namedAround(near: ReadonlySet<GraphNode>): ReadonlySet<GraphNode> {
  const [focus, ...neighbours] = near;
  if (!focus) return near;
  neighbours.sort((a, b) => b.degree - a.degree);
  return new Set([focus, ...neighbours.slice(0, NAMED_NEIGHBOURS)]);
}

export interface FrameLabel {
  text: string;
  left: number;
  top: number;
  alpha: number;
  /** Named over the lines on purpose, so it needs the halo to read. */
  halo: boolean;
}

export interface LabelScene {
  nodes: readonly GraphNode[];
  /** The graph's own place in the canvas: the point it's drawn around, and its zoom. */
  originX: number;
  originY: number;
  scale: number;
  size: { width: number; height: number };
  blocked: readonly Rect[];
  active: string | null;
  near: ReadonlySet<GraphNode>;
  dim: number;
  /** How far names are in from zooming alone: 0 none, 1 all. */
  zoomed: number;
  /** Whether these notes are few enough to name them all. */
  namesMatches: boolean;
  filterDim: number;
  filteredOut: (node: GraphNode) => boolean;
  /** How visible a note is, from dimming and filtering. */
  fade: (node: GraphNode) => number;
  radiusOf: (node: GraphNode) => number;
  measure: (text: string) => number;
}

/** The names to draw this frame, in pixels on the canvas. */
export function labelsFor({
  nodes,
  originX,
  originY,
  scale,
  size,
  blocked,
  active,
  near,
  dim,
  zoomed,
  namesMatches,
  filterDim,
  filteredOut,
  fade,
  radiusOf,
  measure,
}: LabelScene): FrameLabel[] {
  const named = dim > 0 ? namedAround(near) : new Set<GraphNode>();
  const [focus] = named;
  const wanted: {
    node: GraphNode;
    alpha: number;
    called: number;
    rank: number;
  }[] = [];
  for (const node of nodes) {
    const out = filteredOut(node);
    const called = Math.max(
      node.id === active ? 1 : 0,
      named.has(node) ? dim : 0,
      namesMatches && !out ? filterDim : 0,
    );
    // Names of notes filtered out go entirely, or they'd be a smear of grey over the rest.
    const alpha = Math.max(zoomed, called) * fade(node) * (out ? 1 - filterDim : 1);
    if (alpha < 0.02) continue;
    const rank = node === focus ? 3 : node.id === active ? 2 : called > 0 ? 1 : 0;
    wanted.push({ node, alpha, called, rank });
  }
  wanted.sort((a, b) => b.rank - a.rank || b.node.degree - a.node.degree);

  const wishes = wanted.map((want) => {
    const { node, called } = want;
    const text = shortened(node.label);
    const screenY = originY + node.y * scale;
    const radius = radiusOf(node) * scale;
    return {
      item: { ...want, text },
      x: originX + node.x * scale,
      below: screenY + radius + LABEL_OFFSET,
      above: screenY - radius - LABEL_OFFSET,
      width: measure(text),
      keepInside: called > 0,
    };
  });
  return placeLabels(wishes, size, blocked).map(({ item, left, top }) => ({
    text: item.text,
    left,
    top,
    alpha: item.alpha,
    halo: item.called > 0,
  }));
}
