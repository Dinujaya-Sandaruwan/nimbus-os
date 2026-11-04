/**
 * Lays out the graph: every note pushes away from nearby notes, every link
 * pulls its two ends together, and a gentle pull holds things near the middle.
 * The push uses a grid, so only nearby notes count and a large vault stays
 * cheap. It cools over time and stops, so it costs nothing once settled.
 */

export interface GraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How many links touch it, which sets its size. */
  degree: number;
  /** A link to a note not created yet. */
  ghost: boolean;
  /** Its own colour, if it has one rather than the plain one. */
  color: string | null;
  /** Held in place while it's being dragged. */
  pinned: boolean;
}

export interface GraphEdge {
  from: number;
  to: number;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphInput {
  id: string;
  label: string;
  ghost?: boolean;
  color?: string | null;
}

const REPEL_RANGE = 160;
// The push is kept well below the pull: with the push on top, every link stretched to several
// times its length, the link slider did next to nothing, and any vault came out a round disc.
const REPEL_STRENGTH = 60;
const LINK_LENGTH = 56;
const LINK_STRENGTH = 0.2;
const CENTER_STRENGTH = 0.003;
const DAMPING = 0.82;
const MAX_SPEED = 24;
const COOL_RATE = 0.992;
const SETTLED_BELOW = 0.02;

/** What can be turned up and down: how long links are, and times the usual push. */
export interface Forces {
  linkLength: number;
  repel: number;
}

const USUAL_FORCES: Forces = { linkLength: LINK_LENGTH, repel: 1 };

/** Gives new nodes a spot on a spiral, keeping the place of any already placed. */
export function buildGraph(
  inputs: readonly GraphInput[],
  links: readonly (readonly [string, string])[],
  previous?: Pick<GraphData, 'nodes'>,
): GraphData {
  const placed = new Map(previous?.nodes.map((node) => [node.id, node]));
  const nodes: GraphNode[] = inputs.map((input, index) => {
    const old = placed.get(input.id);
    const angle = index * 2.399963;
    const radius = 14 * Math.sqrt(index + 1);
    return {
      id: input.id,
      label: input.label,
      x: old?.x ?? Math.cos(angle) * radius,
      y: old?.y ?? Math.sin(angle) * radius,
      vx: old?.vx ?? 0,
      vy: old?.vy ?? 0,
      degree: 0,
      ghost: input.ghost ?? false,
      color: input.color ?? null,
      pinned: old?.pinned ?? false,
    };
  });
  const indexOf = new Map(nodes.map((node, index) => [node.id, index]));
  const seen = new Set<string>();
  const edges: GraphEdge[] = [];
  for (const [fromId, toId] of links) {
    const from = indexOf.get(fromId);
    const to = indexOf.get(toId);
    if (from === undefined || to === undefined || from === to) continue;
    const key = from < to ? `${from}:${to}` : `${to}:${from}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ from, to });
    const start = nodes[from];
    const end = nodes[to];
    if (start) start.degree++;
    if (end) end.degree++;
  }
  return { nodes, edges };
}

export class Simulation {
  /** How lively it is: 1 is fully awake, and it stops near 0. */
  constructor(
    public readonly graph: GraphData,
    public heat = 1,
    public forces: Forces = USUAL_FORCES,
  ) {}

  get settled(): boolean {
    return this.heat < SETTLED_BELOW;
  }

  /** Works ahead for a moment, so the first thing seen is a graph taking shape, not a spiral. */
  warmUp(budgetMs: number, now: () => number = () => performance.now()): void {
    const until = now() + budgetMs;
    while (!this.settled && now() < until) this.step();
  }

  /** Warms it up again after something changes. */
  wake(heat = 0.6): void {
    this.heat = Math.max(this.heat, heat);
  }

  step(): void {
    const { nodes, edges } = this.graph;
    this.repel(nodes);
    for (const { from, to } of edges) {
      const a = nodes[from];
      const b = nodes[to];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 1;
      const pull = ((distance - this.forces.linkLength) * LINK_STRENGTH * this.heat) / distance;
      a.vx += dx * pull;
      a.vy += dy * pull;
      b.vx -= dx * pull;
      b.vy -= dy * pull;
    }
    for (const node of nodes) {
      node.vx -= node.x * CENTER_STRENGTH * this.heat;
      node.vy -= node.y * CENTER_STRENGTH * this.heat;
      node.vx *= DAMPING;
      node.vy *= DAMPING;
      if (node.pinned) {
        node.vx = 0;
        node.vy = 0;
        continue;
      }
      const speed = Math.hypot(node.vx, node.vy);
      const scale = speed > MAX_SPEED ? MAX_SPEED / speed : 1;
      node.x += node.vx * scale;
      node.y += node.vy * scale;
    }
    this.heat *= COOL_RATE;
  }

  /** Pushes apart nodes in the same or neighbouring grid cells. */
  private repel(nodes: GraphNode[]): void {
    const cells = new Map<string, number[]>();
    nodes.forEach((node, index) => {
      const key = `${Math.floor(node.x / REPEL_RANGE)},${Math.floor(node.y / REPEL_RANGE)}`;
      const cell = cells.get(key);
      if (cell) cell.push(index);
      else cells.set(key, [index]);
    });
    for (const [key, members] of cells) {
      const [cx = 0, cy = 0] = key.split(',').map(Number);
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const others = cells.get(`${gx},${gy}`);
          if (!others) continue;
          for (const i of members) {
            for (const j of others) if (i < j) this.push(nodes, i, j);
          }
        }
      }
    }
  }

  private push(nodes: GraphNode[], i: number, j: number): void {
    const a = nodes[i];
    const b = nodes[j];
    if (!a || !b) return;
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let squared = dx * dx + dy * dy;
    if (squared === 0) {
      // Exactly on top of each other: split them the same way every time.
      dx = (i % 7) - 3 || 1;
      dy = (j % 5) - 2 || 1;
      squared = dx * dx + dy * dy;
    }
    if (squared > REPEL_RANGE * REPEL_RANGE) return;
    const force = (REPEL_STRENGTH * this.forces.repel * this.heat) / squared;
    a.vx -= dx * force;
    a.vy -= dy * force;
    b.vx += dx * force;
    b.vy += dy * force;
  }
}

/** The notes within `hops` links of one, for the local view. */
export function neighbourhood(
  start: string,
  links: readonly (readonly [string, string])[],
  hops: number,
): Set<string> {
  const around = new Map<string, string[]>();
  for (const [a, b] of links) {
    (around.get(a) ?? around.set(a, []).get(a))?.push(b);
    (around.get(b) ?? around.set(b, []).get(b))?.push(a);
  }
  const reached = new Set([start]);
  let frontier = [start];
  for (let hop = 0; hop < hops; hop++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const other of around.get(id) ?? []) {
        if (reached.has(other)) continue;
        reached.add(other);
        next.push(other);
      }
    }
    frontier = next;
  }
  return reached;
}

export const nodeRadius = (node: Pick<GraphNode, 'degree'>, size = 1) =>
  (3 + Math.min(9, Math.sqrt(node.degree) * 1.6)) * size;

/** The node under a world position, if any; the top-most nearest one. */
export function nodeAt(
  graph: GraphData,
  x: number,
  y: number,
  slack: number,
  allowed?: (node: GraphNode) => boolean,
  size = 1,
): GraphNode | null {
  let best: GraphNode | null = null;
  let bestDistance = Infinity;
  for (const node of graph.nodes) {
    if (allowed && !allowed(node)) continue;
    const distance = Math.hypot(node.x - x, node.y - y);
    if (distance < nodeRadius(node, size) + slack && distance < bestDistance) {
      best = node;
      bestDistance = distance;
    }
  }
  return best;
}
