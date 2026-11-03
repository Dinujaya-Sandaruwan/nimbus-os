import { Maximize2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';

import { useLatest } from '@/hooks/useLatest';

import type { LinkGraph } from '../../shared/links';
import { isNote, noteTitle } from '../../shared/resolve';
import type { VaultFile, VaultNavigator } from '../../shared/types';
import { Spinner } from '../../shared/ui';

import {
  buildGraph,
  neighbourhood,
  nodeAt,
  nodeRadius,
  Simulation,
  type GraphData,
  type GraphInput,
  type GraphNode,
} from './simulation';
import styles from './GraphView.module.css';

interface GraphViewProps {
  files: ReadonlyMap<string, VaultFile>;
  links: LinkGraph;
  activeRel: string | null;
  /** Still reading notes, so links are still being found. */
  reading: boolean;
  nav: VaultNavigator;
}

interface View {
  x: number;
  y: number;
  scale: number;
}

type Scope = 'global' | 'local';

const LOCAL_HOPS = 2;
const CLICK_SLOP = 4;
const MIN_SCALE = 0.1;
const MAX_SCALE = 6;
/** Steps worked through per frame; a very large vault takes fewer. */
const STEPS_PER_FRAME = 1;
const LABELS_AT_SCALE = 0.85;

interface Colours {
  node: string;
  ghost: string;
  active: string;
  edge: string;
  edgeLit: string;
  text: string;
}

/** Colours come from the theme, whichever is on. */
function readColours(element: HTMLElement): Colours {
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

function gatherGraph(files: GraphViewProps['files'], links: LinkGraph) {
  const inputs: GraphInput[] = [];
  for (const file of files.values()) {
    if (isNote(file.rel)) inputs.push({ id: file.rel, label: noteTitle(file.rel) });
  }
  const pairs: [string, string][] = [];
  for (const [from, outgoing] of links.outgoing) {
    for (const { to } of outgoing) if (to && isNote(to)) pairs.push([from, to]);
  }
  for (const [key, { target, from }] of links.unresolved) {
    const id = `?${key}`;
    inputs.push({ id, label: target, ghost: true });
    for (const rel of from) pairs.push([rel, id]);
  }
  return { inputs, pairs };
}

/** Every note and how they link, as a picture to move around and click through. */
export function GraphView({ files, links, activeRel, reading, nav }: GraphViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scope, setScope] = useState<Scope>('global');
  const latestNav = useLatest(nav);
  const latestActive = useLatest(activeRel);

  const { inputs, pairs } = useMemo(() => gatherGraph(files, links), [files, links]);
  const { shownInputs, shownPairs } = useMemo(() => {
    if (scope === 'global' || !activeRel) return { shownInputs: inputs, shownPairs: pairs };
    const near = neighbourhood(activeRel, pairs, LOCAL_HOPS);
    return {
      shownInputs: inputs.filter((input) => near.has(input.id)),
      shownPairs: pairs.filter(([a, b]) => near.has(a) && near.has(b)),
    };
  }, [scope, activeRel, inputs, pairs]);

  const graph = useRef<GraphData | null>(null);
  const simulation = useRef<Simulation | null>(null);
  const view = useRef<View>({ x: 0, y: 0, scale: 1 });
  const hover = useRef<GraphNode | null>(null);
  const drag = useRef<{
    node: GraphNode | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    newTab: boolean;
  } | null>(null);
  const frame = useRef(0);
  const colours = useRef<Colours | null>(null);
  const needsDraw = useRef(true);
  const fitPending = useRef(true);
  const draw = useRef<() => void>(() => undefined);
  const schedule = useRef<() => void>(() => undefined);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext('2d');
    if (!context) return;

    colours.current = readColours(element);

    const paint = () => {
      const data = graph.current;
      const palette = colours.current;
      if (!data || !palette) return;
      const { width, height } = element.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const wantWidth = Math.round(width * ratio);
      const wantHeight = Math.round(height * ratio);
      if (element.width !== wantWidth) element.width = wantWidth;
      if (element.height !== wantHeight) element.height = wantHeight;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const { x, y, scale } = view.current;
      context.translate(width / 2 + x, height / 2 + y);
      context.scale(scale, scale);

      const lit = hover.current;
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

      const active = latestActive.current;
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
              : palette.node;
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
          scale >= LABELS_AT_SCALE ||
          index === litIndex ||
          litNodes.has(index) ||
          node.id === active;
        if (!named) return;
        const dim = lit && index !== litIndex && !litNodes.has(index);
        context.globalAlpha = dim ? 0.3 : 0.9;
        const label = node.label.length > 34 ? `${node.label.slice(0, 33)}…` : node.label;
        context.fillText(label, node.x, node.y + nodeRadius(node) + 3);
      });
      context.globalAlpha = 1;
    };
    draw.current = paint;

    const tick = () => {
      frame.current = 0;
      const running = simulation.current;
      const moving = running && !running.settled;
      if (moving) {
        for (let i = 0; i < STEPS_PER_FRAME; i++) running.step();
        needsDraw.current = true;
        if (fitPending.current && graph.current) {
          fitView(graph.current, element, view.current);
        }
      }
      if (needsDraw.current) {
        needsDraw.current = false;
        paint();
      }
      // It stops asking for frames when there's nothing moving, so an idle graph costs nothing.
      if (moving) frame.current = requestAnimationFrame(tick);
    };
    schedule.current = () => {
      needsDraw.current = true;
      if (!frame.current) frame.current = requestAnimationFrame(tick);
    };

    const resize = new ResizeObserver(() => schedule.current());
    resize.observe(element);
    const theme = new MutationObserver(() => {
      colours.current = readColours(element);
      schedule.current();
    });
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    });

    return () => {
      resize.disconnect();
      theme.disconnect();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
    // The drawing reads what it needs through refs, so this is set up once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const previous = graph.current ?? undefined;
    const next = buildGraph(shownInputs, shownPairs, previous);
    graph.current = next;
    const running = new Simulation(next);
    simulation.current = running;
    if (previous) running.wake(0.4);
    hover.current = null;
    schedule.current();
  }, [shownInputs, shownPairs]);

  useEffect(() => {
    fitPending.current = true;
    simulation.current?.wake(0.5);
    schedule.current();
  }, [scope]);

  useEffect(() => {
    schedule.current();
  }, [activeRel]);

  const toWorld = (clientX: number, clientY: number) => {
    const element = canvas.current;
    const { x, y, scale } = view.current;
    const box = element?.getBoundingClientRect();
    return {
      x: (clientX - (box?.left ?? 0) - (box?.width ?? 0) / 2 - x) / scale,
      y: (clientY - (box?.top ?? 0) - (box?.height ?? 0) / 2 - y) / scale,
    };
  };

  const pointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const spot = toWorld(event.clientX, event.clientY);
    const node = graph.current
      ? nodeAt(graph.current, spot.x, spot.y, 4 / view.current.scale)
      : null;
    fitPending.current = false;
    drag.current = {
      node,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
      newTab: event.metaKey || event.ctrlKey,
    };
  };

  const pointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const dragging = drag.current;
    if (dragging) {
      const distance = Math.hypot(event.clientX - dragging.startX, event.clientY - dragging.startY);
      if (distance > CLICK_SLOP) dragging.moved = true;
      if (dragging.node) {
        if (dragging.moved) {
          const spot = toWorld(event.clientX, event.clientY);
          dragging.node.x = spot.x;
          dragging.node.y = spot.y;
          dragging.node.pinned = true;
          simulation.current?.wake(0.25);
        }
      } else {
        view.current.x += event.clientX - dragging.lastX;
        view.current.y += event.clientY - dragging.lastY;
      }
      dragging.lastX = event.clientX;
      dragging.lastY = event.clientY;
      schedule.current();
      return;
    }
    const spot = toWorld(event.clientX, event.clientY);
    const over = graph.current
      ? nodeAt(graph.current, spot.x, spot.y, 4 / view.current.scale)
      : null;
    if (over !== hover.current) {
      hover.current = over;
      event.currentTarget.style.cursor = over ? 'pointer' : 'grab';
      schedule.current();
    }
  };

  const pointerUp = () => {
    const dragging = drag.current;
    drag.current = null;
    if (!dragging?.node) return;
    dragging.node.pinned = false;
    if (dragging.moved) return;
    const { id } = dragging.node;
    if (id.startsWith('?')) {
      void latestNav.current.follow(dragging.node.label, latestActive.current ?? '', {
        newTab: dragging.newTab,
      });
    } else {
      void latestNav.current.open(id, { newTab: dragging.newTab });
    }
  };

  const wheel = (event: WheelEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const current = view.current;
    const factor = Math.exp(-event.deltaY * 0.0015);
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, current.scale * factor));
    const px = event.clientX - box.left - box.width / 2;
    const py = event.clientY - box.top - box.height / 2;
    current.x = px - ((px - current.x) * scale) / current.scale;
    current.y = py - ((py - current.y) * scale) / current.scale;
    current.scale = scale;
    fitPending.current = false;
    schedule.current();
  };

  const noteCount = shownInputs.filter((input) => !input.ghost).length;
  return (
    <div className={styles.wrap}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        role="img"
        aria-label={`Graph of ${noteCount} notes and ${shownPairs.length} links`}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        onPointerLeave={() => {
          if (hover.current && !drag.current) {
            hover.current = null;
            schedule.current();
          }
        }}
        onWheel={wheel}
      />
      <div className={styles.controls}>
        <div className={styles.segment} role="group" aria-label="Which notes to show">
          <button
            type="button"
            aria-pressed={scope === 'global'}
            className={scope === 'global' ? styles.on : undefined}
            onClick={() => setScope('global')}
          >
            All notes
          </button>
          <button
            type="button"
            aria-pressed={scope === 'local'}
            className={scope === 'local' ? styles.on : undefined}
            disabled={!activeRel}
            title={activeRel ? undefined : 'Open a note first'}
            onClick={() => setScope('local')}
          >
            Around this note
          </button>
        </div>
        <button
          type="button"
          className={styles.fit}
          aria-label="Fit to window"
          title="Fit to window"
          onClick={() => {
            const element = canvas.current;
            if (element && graph.current) fitView(graph.current, element, view.current);
            schedule.current();
          }}
        >
          <Maximize2 size={13} />
        </button>
      </div>
      <div className={styles.status} role="status">
        {reading && <Spinner size={12} />}
        {noteCount} {noteCount === 1 ? 'note' : 'notes'}
        {reading ? ', still reading links' : ''}
      </div>
    </div>
  );
}

/** Scales and centres the view so every node fits. */
function fitView(graph: GraphData, element: HTMLElement, view: View): void {
  if (!graph.nodes.length) return;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const node of graph.nodes) {
    left = Math.min(left, node.x);
    right = Math.max(right, node.x);
    top = Math.min(top, node.y);
    bottom = Math.max(bottom, node.y);
  }
  const { width, height } = element.getBoundingClientRect();
  const margin = 48;
  const scale = Math.min(
    MAX_SCALE,
    Math.max(
      MIN_SCALE,
      Math.min(
        (width - margin * 2) / Math.max(1, right - left),
        (height - margin * 2) / Math.max(1, bottom - top),
        1.6,
      ),
    ),
  );
  view.scale = scale;
  view.x = (-(left + right) / 2) * scale;
  view.y = (-(top + bottom) / 2) * scale;
}
