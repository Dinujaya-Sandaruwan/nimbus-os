import { LABEL_HEIGHT, LABEL_PX, labelsFor, type Rect } from './labels';
import type { GraphData, GraphNode } from './simulation';
import { nodeRadius } from './simulation';
import type { View } from './view';

/** How much zooming it takes a name to come in fully, after the zoom it starts at. */
const LABELS_FADE_OVER = 0.4;
/** Solid enough to quiet the lines under a name, thin enough to see a note there. */
const LABEL_PLATE = 0.78;
/** However far out you zoom, a note is still this big on screen. */
const SMALLEST_RADIUS_PX = 2.5;
const EDGE_ALPHA = 0.55;
const GHOST_ALPHA = 0.55;
/** How much of itself the rest of the graph loses around a hovered note. */
const DIMMED_BY = 0.85;
/** How much of itself a note loses for not matching the filter. */
const FILTERED_BY = 0.92;
/** With this few left by the filter, there's room to name them all. */
const NAMED_MATCHES = 40;

export interface Colours {
  node: string;
  ghost: string;
  accent: string;
  edge: string;
  text: string;
  /** Behind names that have to read over lines. */
  surface: string;
}

/** Colours come from the theme, whichever is on. */
export function readColours(element: HTMLElement): Colours {
  const style = getComputedStyle(element);
  const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    node: token('--text-secondary', '#888'),
    ghost: token('--text-tertiary', '#aaa'),
    accent: token('--accent', '#3b82f6'),
    edge: token('--text-tertiary', '#aaa'),
    text: token('--text-primary', '#222'),
    surface: token('--surface', '#fff'),
  };
}

export interface Scene {
  /** The note in front. */
  active: string | null;
  /** The node under the pointer. */
  hovered: GraphNode | null;
  /** The hovered node and those linked to it, kept while the dimming fades back out. */
  near: ReadonlySet<GraphNode>;
  /** How far the rest of the graph has dimmed: 0 not at all, 1 fully. */
  dim: number;
  /** Which notes the filter leaves, kept while the filter fades away. */
  matched: ReadonlySet<string> | null;
  /** How far the notes it leaves out have faded. */
  filterDim: number;
  /** What sits on top of the canvas, in its pixels, which names mustn't run under. */
  blocked: readonly Rect[];
  /** Times the usual size of a note. */
  nodeSize: number;
  /** The zoom at which names start to come in. */
  labelsFrom: number;
}

/** How visible names are at a zoom: none when far out, all when close. */
export const labelOpacity = (scale: number, from: number) =>
  Math.min(1, Math.max(0, (scale - from) / LABELS_FADE_OVER));

/** A node's size in the graph's own units at a zoom. */
export const shownRadius = (node: Pick<GraphNode, 'degree'>, scale: number, size = 1) =>
  Math.max(nodeRadius(node, size), SMALLEST_RADIUS_PX / scale);

/** A node and those it links to. */
export function around(graph: GraphData, node: GraphNode): Set<GraphNode> {
  const near = new Set([node]);
  for (const { from, to } of graph.edges) {
    const a = graph.nodes[from];
    const b = graph.nodes[to];
    if (!a || !b) continue;
    if (a === node) near.add(b);
    if (b === node) near.add(a);
  }
  return near;
}

/** Widths of names, kept because measuring every one on every frame adds up. */
const widths = new Map<string, number>();
const MOST_WIDTHS = 5000;

function widthOf(context: CanvasRenderingContext2D, text: string): number {
  const known = widths.get(text);
  if (known !== undefined) return known;
  if (widths.size >= MOST_WIDTHS) widths.clear();
  const width = context.measureText(text).width;
  widths.set(text, width);
  return width;
}

/** Draws one frame. It asks for nothing but what it's given, so it can be called any time. */
export function paintGraph(
  context: CanvasRenderingContext2D,
  element: HTMLCanvasElement,
  data: GraphData,
  { x, y, scale }: View,
  palette: Colours,
  { active, hovered, near, dim, matched, filterDim, blocked, nodeSize, labelsFrom }: Scene,
): void {
  const { width, height } = element.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const wantWidth = Math.round(width * ratio);
  const wantHeight = Math.round(height * ratio);
  if (element.width !== wantWidth) element.width = wantWidth;
  if (element.height !== wantHeight) element.height = wantHeight;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.translate(width / 2 + x, height / 2 + y);
  context.scale(scale, scale);

  // Only what's in the window gets drawn, which is most of the saving when zoomed in.
  const slack = 160 / scale;
  const left = (-width / 2 - x) / scale - slack;
  const right = (width / 2 - x) / scale + slack;
  const top = (-height / 2 - y) / scale - slack;
  const bottom = (height / 2 - y) / scale + slack;
  const inView = ({ x: nx, y: ny }: GraphNode) =>
    nx >= left && nx <= right && ny >= top && ny <= bottom;

  const filteredOut = (node: GraphNode) => matched !== null && !matched.has(node.id);
  const lines = new Path2D();
  const litLines = new Path2D();
  const outLines = new Path2D();
  for (const { from, to } of data.edges) {
    const a = data.nodes[from];
    const b = data.nodes[to];
    if (!a || !b || !(inView(a) || inView(b))) continue;
    const path =
      hovered && (a === hovered || b === hovered)
        ? litLines
        : filteredOut(a) || filteredOut(b)
          ? outLines
          : lines;
    path.moveTo(a.x, a.y);
    path.lineTo(b.x, b.y);
  }
  context.lineWidth = 0.8 / scale;
  context.strokeStyle = palette.edge;
  context.globalAlpha = EDGE_ALPHA * (1 - dim * DIMMED_BY);
  context.stroke(lines);
  context.globalAlpha *= 1 - filterDim * FILTERED_BY;
  context.stroke(outLines);
  context.globalAlpha = Math.max(EDGE_ALPHA, dim);
  context.strokeStyle = palette.accent;
  context.lineWidth = 1.3 / scale;
  context.stroke(litLines);

  const fade = (node: GraphNode) =>
    (near.has(node) ? 1 : 1 - dim * DIMMED_BY) *
    (filteredOut(node) ? 1 - filterDim * FILTERED_BY : 1);

  for (const node of data.nodes) {
    if (!inView(node)) continue;
    const radius = shownRadius(node, scale, nodeSize);
    context.globalAlpha = fade(node) * (node.ghost ? GHOST_ALPHA : 1);
    context.fillStyle = node.ghost ? palette.ghost : (node.color ?? palette.node);
    context.beginPath();
    context.arc(node.x, node.y, radius, 0, Math.PI * 2);
    context.fill();
    if (node.id === active || node === hovered) {
      // A ring rather than a new fill, so the note keeps the colour that says where it lives.
      context.globalAlpha = fade(node);
      context.strokeStyle = palette.accent;
      context.lineWidth = 1.5 / scale;
      context.beginPath();
      context.arc(node.x, node.y, radius + 2.5 / scale, 0, Math.PI * 2);
      context.stroke();
    }
  }

  // Names come in as you zoom, and always for the note in front and what's hovered. They're
  // drawn in the canvas's own pixels, as what they have to avoid is measured in those.
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.textAlign = 'left';
  context.textBaseline = 'top';
  context.lineJoin = 'round';
  context.font = `${LABEL_PX}px system-ui, sans-serif`;
  const labels = labelsFor({
    nodes: data.nodes.filter(inView),
    originX: width / 2 + x,
    originY: height / 2 + y,
    scale,
    size: { width, height },
    blocked,
    active,
    near,
    dim,
    zoomed: labelOpacity(scale, labelsFrom),
    namesMatches: matched !== null && matched.size <= NAMED_MATCHES,
    filterDim,
    filteredOut,
    fade,
    radiusOf: (node) => shownRadius(node, scale, nodeSize),
    measure: (text) => widthOf(context, text),
  });
  // A plate in the page's own colour, or the links crossing a name run through its letters.
  context.fillStyle = palette.surface;
  for (const { text, left, top, alpha } of labels) {
    context.globalAlpha = alpha * LABEL_PLATE;
    context.beginPath();
    context.roundRect(left - 3, top - 1, widthOf(context, text) + 6, LABEL_HEIGHT, 3);
    context.fill();
  }
  context.strokeStyle = palette.surface;
  context.lineWidth = 3;
  context.fillStyle = palette.text;
  for (const { text, left, top, alpha } of labels) {
    context.globalAlpha = alpha;
    context.strokeText(text, left, top);
    context.fillText(text, left, top);
  }
  context.globalAlpha = 1;
}
