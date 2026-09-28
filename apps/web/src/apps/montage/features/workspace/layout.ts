/**
 * Panel layouts as a tree: splits lay their children out in a row or a
 * column, and frames hold a stack of panels shown as tabs. Every change
 * makes a new tree.
 */
import type { PanelId } from '../../shared/panels';

interface NodeBase {
  id: string;
  /** Share of the parent split's free space. */
  size: number;
  /** A fixed length in pixels along the parent split, instead of a share. */
  fixed?: number;
}

export interface Frame extends NodeBase {
  kind: 'frame';
  panels: PanelId[];
  active: PanelId;
}

export interface Split extends NodeBase {
  kind: 'split';
  direction: 'row' | 'column';
  children: LayoutNode[];
}

export type LayoutNode = Frame | Split;

/** Where a dragged panel lands on a frame: in its tabs, or beside it. */
export type DockZone = 'center' | 'left' | 'right' | 'top' | 'bottom';

let counter = 0;
function nodeId(prefix: string): string {
  counter += 1;
  return `${prefix}-${String(counter)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function frame(panels: PanelId[], size = 1, fixed?: number): Frame {
  const [first] = panels;
  if (!first) throw new Error('A frame needs a panel');
  return { kind: 'frame', id: nodeId('frame'), panels, active: first, size, fixed };
}

export function row(children: LayoutNode[], size = 1): Split {
  return { kind: 'split', id: nodeId('split'), direction: 'row', children, size };
}

export function column(children: LayoutNode[], size = 1): Split {
  return { kind: 'split', id: nodeId('split'), direction: 'column', children, size };
}

export function frames(node: LayoutNode): Frame[] {
  return node.kind === 'frame' ? [node] : node.children.flatMap(frames);
}

export function findFrame(node: LayoutNode, id: string): Frame | null {
  return frames(node).find((f) => f.id === id) ?? null;
}

export function frameOf(node: LayoutNode, panel: PanelId): Frame | null {
  return frames(node).find((f) => f.panels.includes(panel)) ?? null;
}

export function hasPanel(node: LayoutNode, panel: PanelId): boolean {
  return frameOf(node, panel) !== null;
}

/** Replaces the node with `id` by what `fn` returns (null removes it). */
function update(
  node: LayoutNode,
  id: string,
  fn: (node: LayoutNode) => LayoutNode | null,
): LayoutNode | null {
  if (node.id === id) return fn(node);
  if (node.kind === 'frame') return node;
  let changed = false;
  const children: LayoutNode[] = [];
  for (const child of node.children) {
    const next = update(child, id, fn);
    if (next !== child) changed = true;
    if (next) children.push(next);
  }
  if (!changed) return node;
  if (!children.length) return null;
  const [only] = children;
  // A split left with one child gives way to it.
  if (only && children.length === 1) return { ...only, size: node.size, fixed: node.fixed };
  return { ...node, children };
}

function updateRoot(root: LayoutNode, id: string, fn: (node: LayoutNode) => LayoutNode | null) {
  return update(root, id, fn) ?? root;
}

/** Brings a panel to the front of its frame. */
export function activate(root: LayoutNode, panel: PanelId): LayoutNode {
  const target = frameOf(root, panel);
  if (!target || target.active === panel) return root;
  return updateRoot(root, target.id, (node) => ({ ...node, active: panel }) as Frame);
}

/**
 * Sets new lengths for children of a split, by index, as a divider drag
 * does. Each length is in the child's own unit: pixels for fixed children,
 * a share for the rest.
 */
export function resize(
  root: LayoutNode,
  splitId: string,
  lengths: Record<number, number>,
): LayoutNode {
  return updateRoot(root, splitId, (node) => {
    if (node.kind !== 'split') return node;
    const children = node.children.map((child, i) => {
      const length = lengths[i];
      if (length === undefined) return child;
      return child.fixed === undefined ? { ...child, size: length } : { ...child, fixed: length };
    });
    return { ...node, children };
  });
}

/** Takes a panel out of the layout; its frame goes when it empties. The last panel stays. */
export function removePanel(root: LayoutNode, panel: PanelId): LayoutNode {
  const source = frameOf(root, panel);
  if (!source) return root;
  if (source.panels.length === 1 && frames(root).length === 1) return root;
  return updateRoot(root, source.id, (node) => {
    const f = node as Frame;
    const panels = f.panels.filter((p) => p !== panel);
    const [first] = panels;
    if (!first) return null;
    const index = f.panels.indexOf(panel);
    const active = f.active === panel ? (panels[Math.max(0, index - 1)] ?? first) : f.active;
    return { ...f, panels, active };
  });
}

/** Moves a panel onto a frame's tabs, or into a new frame beside it. */
export function dockPanel(
  root: LayoutNode,
  panel: PanelId,
  targetId: string,
  zone: DockZone,
): LayoutNode {
  const target = findFrame(root, targetId);
  if (!target) return root;
  const alone = target.panels.length === 1 && target.panels[0] === panel;
  if (alone) return root;
  if (zone === 'center' && target.panels.includes(panel)) return activate(root, panel);
  const without = removePanel(root, panel);
  if (zone === 'center') {
    return updateRoot(without, targetId, (node) => {
      const f = node as Frame;
      return { ...f, panels: [...f.panels, panel], active: panel };
    });
  }
  const direction = zone === 'left' || zone === 'right' ? 'row' : 'column';
  const before = zone === 'left' || zone === 'top';
  const placed = frame([panel]);
  return updateRoot(without, targetId, (node) => {
    const kept: LayoutNode = { ...node, size: 1, fixed: undefined };
    const children = before ? [placed, kept] : [kept, placed];
    return { ...column(children, node.size), direction, fixed: node.fixed };
  });
}

/** Shows a panel: brings it forward if it's in the layout, or adds it beside `near`. */
export function openPanel(root: LayoutNode, panel: PanelId, near?: PanelId): LayoutNode {
  if (hasPanel(root, panel)) return activate(root, panel);
  const all = frames(root).filter((f) => f.fixed === undefined);
  const target =
    (near && frameOf(root, near)) ?? all.sort((a, b) => b.panels.length - a.panels.length)[0];
  if (!target) return root;
  return dockPanel(root, panel, target.id, 'center');
}

/** Opens a panel if it's closed, or closes it if it's open (Window menu). */
export function togglePanel(root: LayoutNode, panel: PanelId, near?: PanelId): LayoutNode {
  return hasPanel(root, panel) ? removePanel(root, panel) : openPanel(root, panel, near);
}
