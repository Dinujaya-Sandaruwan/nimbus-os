import type { GraphData, GraphNode } from './simulation';
import { nodeRadius } from './simulation';
import type { View } from './view';

const LABELS_AT_SCALE = 0.85;

export interface Colours {
  node: string;
  ghost: string;
  active: string;
  edge: string;
  edgeLit: string;
  text: string;
}

/** Colours come from the theme, whichever is on. */
export function readColours(element: HTMLElement): Colours {
  const style = getComputedStyle(element);
  const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    node: token('--text-secondary', '#888'),
    ghost: token('--text-tertiary', '#aaa'),
    active: token('--accent', '#3b82f6'),
    edge: token('--separator', '#ccc'),
    edgeLit: token('--accent', '#3b82f6'),
    text: token('--text-primary', '#222'),
  };
}

export interface Scene {
  /** The note in front. */
  active: string | null;
  /** The node under the pointer. */
  lit: GraphNode | null;
}

/** Draws one frame. It asks for nothing but what it's given, so it can be called any time. */
export function paintGraph(
  context: CanvasRenderingContext2D,
  element: HTMLCanvasElement,
  data: GraphData,
  { x, y, scale }: View,
  palette: Colours,
  { active, lit }: Scene,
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

  const litIndex = lit ? data.nodes.indexOf(lit) : -1;
  const lines = new Path2D();
  const litLines = new Path2D();
  const litNodes = new Set<number>();
  for (const { from, to } of data.edges) {
    const a = data.nodes[from];
    const b = data.nodes[to];
    if (!a || !b) continue;
    const isLit = from === litIndex || to === litIndex;
    const path = isLit ? litLines : lines;
    path.moveTo(a.x, a.y);
    path.lineTo(b.x, b.y);
    if (isLit) {
      litNodes.add(from);
      litNodes.add(to);
    }
  }
  context.lineWidth = 0.8 / Math.max(scale, 0.5);
  context.strokeStyle = palette.edge;
  context.globalAlpha = lit ? 0.35 : 1;
  context.stroke(lines);
  context.globalAlpha = 1;
  context.strokeStyle = palette.edgeLit;
  context.lineWidth = 1.2 / Math.max(scale, 0.5);
  context.stroke(litLines);

  data.nodes.forEach((node, index) => {
    const radius = nodeRadius(node);
    const isActive = node.id === active;
    const dim = lit && index !== litIndex && !litNodes.has(index);
    context.globalAlpha = dim ? 0.3 : node.ghost ? 0.55 : 1;
    context.beginPath();
    context.arc(node.x, node.y, isActive ? radius + 1.5 : radius, 0, Math.PI * 2);
    context.fillStyle =
      isActive || index === litIndex
        ? palette.active
        : node.ghost
          ? palette.ghost
          : (node.color ?? palette.node);
    context.fill();
  });
  context.globalAlpha = 1;

  // Names come in as you zoom, and always for what's hovered and around it.
  context.fillStyle = palette.text;
  context.textAlign = 'center';
  context.textBaseline = 'top';
  context.font = `${11 / Math.max(scale, 0.7)}px system-ui, sans-serif`;
  data.nodes.forEach((node, index) => {
    const named =
      scale >= LABELS_AT_SCALE || index === litIndex || litNodes.has(index) || node.id === active;
    if (!named) return;
    const dim = lit && index !== litIndex && !litNodes.has(index);
    context.globalAlpha = dim ? 0.3 : 0.9;
    const label = node.label.length > 34 ? `${node.label.slice(0, 33)}…` : node.label;
    context.fillText(label, node.x, node.y + nodeRadius(node) + 3);
  });
  context.globalAlpha = 1;
}
