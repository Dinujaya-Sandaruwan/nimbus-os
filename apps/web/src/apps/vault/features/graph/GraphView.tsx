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
  Simulation,
  type GraphData,
  type GraphInput,
  type GraphNode,
} from './simulation';
import { colourer, type GraphGroup } from './colours';
import { approach, fitted, zoomedAt, type View } from './view';
import { around, paintGraph, readColours, type Colours } from './paint';
import styles from './GraphView.module.css';

interface GraphViewProps {
  files: ReadonlyMap<string, VaultFile>;
  links: LinkGraph;
  activeRel: string | null;
  /** Still reading notes, so links are still being found. */
  reading: boolean;
  nav: VaultNavigator;
  /** The vault's own colour groups, which win over folder colours. */
  groups?: readonly GraphGroup[];
}

const NO_GROUPS: readonly GraphGroup[] = [];

type Scope = 'global' | 'local';

const LOCAL_HOPS = 2;
const CLICK_SLOP = 4;
/** Steps worked through per frame; a very large vault takes fewer. */
const STEPS_PER_FRAME = 1;

/** Someone who has asked for less movement gets the end of a fade without the fade. */
const isStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function gatherGraph(
  files: GraphViewProps['files'],
  links: LinkGraph,
  groups: readonly GraphGroup[],
) {
  const inputs: GraphInput[] = [];
  const notes = [...files.keys()].filter(isNote);
  const colourOf = colourer(notes, groups);
  for (const rel of notes) {
    inputs.push({ id: rel, label: noteTitle(rel), color: colourOf(rel) });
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
export function GraphView({
  files,
  links,
  activeRel,
  reading,
  nav,
  groups = NO_GROUPS,
}: GraphViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scope, setScope] = useState<Scope>('global');
  const latestNav = useLatest(nav);
  const latestActive = useLatest(activeRel);

  const { inputs, pairs } = useMemo(
    () => gatherGraph(files, links, groups),
    [files, links, groups],
  );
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
  const near = useRef<ReadonlySet<GraphNode>>(new Set());
  const dim = useRef(0);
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
  const fitAll = useRef<() => void>(() => undefined);
  const schedule = useRef<() => void>(() => undefined);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext('2d');
    if (!context) return;

    colours.current = readColours(element);

    const fitNow = () => {
      const { width, height } = element.getBoundingClientRect();
      const fit = fitted(graph.current?.nodes ?? [], width, height);
      if (fit) view.current = fit;
    };
    fitAll.current = fitNow;

    const paint = () => {
      const data = graph.current;
      const palette = colours.current;
      if (!data || !palette) return;
      paintGraph(context, element, data, view.current, palette, {
        active: latestActive.current,
        hovered: hover.current,
        near: near.current,
        dim: dim.current,
      });
    };
    draw.current = paint;

    let lastFrame = 0;
    const tick = (now: number) => {
      frame.current = 0;
      const elapsed = lastFrame ? Math.min(now - lastFrame, 50) : 16;
      lastFrame = now;
      const running = simulation.current;
      const settling = running && !running.settled;

      const dimTo = hover.current ? 1 : 0;
      const dimming = dim.current !== dimTo;
      if (dimming) {
        dim.current = isStill() ? dimTo : approach(dim.current, dimTo, elapsed);
        needsDraw.current = true;
      }
      if (!hover.current && dim.current === 0) near.current = new Set();

      if (settling) {
        for (let i = 0; i < STEPS_PER_FRAME; i++) running.step();
        needsDraw.current = true;
        if (fitPending.current) fitNow();
      }
      if (needsDraw.current) {
        needsDraw.current = false;
        paint();
      }
      // It stops asking for frames when there's nothing moving, so an idle graph costs nothing.
      if (settling || dimming) frame.current = requestAnimationFrame(tick);
      else lastFrame = 0;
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
    near.current = new Set();
    dim.current = 0;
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

  const setHovered = (node: GraphNode | null) => {
    hover.current = node;
    // Left as it is when leaving, so what was lit stays lit as the dimming fades back.
    if (node && graph.current) near.current = around(graph.current, node);
    schedule.current();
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
      setHovered(over);
      event.currentTarget.style.cursor = over ? 'pointer' : 'grab';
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
    view.current = zoomedAt(
      view.current,
      event.clientX - box.left - box.width / 2,
      event.clientY - box.top - box.height / 2,
      Math.exp(-event.deltaY * 0.0015),
    );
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
          if (hover.current && !drag.current) setHovered(null);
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
            fitAll.current();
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
