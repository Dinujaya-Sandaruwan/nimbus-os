import { Maximize2, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';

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
import { colourer, legendOf, type GraphGroup } from './colours';
import { GraphLegend } from './GraphLegend';
import { GraphSettings } from './GraphSettings';
import { loadGraphSettings, saveGraphSettings } from './settings';
import type { Rect } from './labels';
import {
  approach,
  fitted,
  insetsFrom,
  sameView,
  stepView,
  wheelFactor,
  zoomedAt,
  type View,
} from './view';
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
  /** How to answer the filter box: the test for a note, or null if it asks nothing. */
  matcherFor?: (query: string) => ((rel: string) => boolean) | null;
}

const NO_GROUPS: readonly GraphGroup[] = [];
const FILTER_DEBOUNCE_MS = 150;

/** Plain words against names, for when nothing better has been offered. */
function matcherByName(query: string) {
  const wanted = query.trim().toLowerCase();
  return wanted ? (rel: string) => rel.toLowerCase().includes(wanted) : null;
}

type Scope = 'global' | 'local';

const LOCAL_HOPS = 2;
const CLICK_SLOP = 4;
/** Steps worked through per frame; a very large vault takes fewer. */
const STEPS_PER_FRAME = 1;

/** How long opening may hold things up to give the layout a head start. */
const START_VIEW: View = { x: 0, y: 0, scale: 1 };
const WARM_UP_MS = 50;
const STILL_WARM_UP_MS = 300;
const RESETTLE_HEAT = 0.3;
/** A slider moved: warm enough that the new shape's there inside a second. */
const SLIDER_HEAT = 0.6;

interface Layout {
  placed: Map<string, GraphNode>;
  shape: string;
}

/**
 * Where notes ended up, kept for the vault after the graph's closed. Opening it again then
 * shows the same picture at once, and all-notes keeps its shape after looking at one note.
 */
const layouts = new WeakMap<object, Layout>();

function layoutFor(vault: object): Layout {
  const known = layouts.get(vault);
  if (known) return known;
  const layout: Layout = { placed: new Map(), shape: '' };
  layouts.set(vault, layout);
  return layout;
}

const shapeOf = ({ nodes, edges }: GraphData) => `${nodes.length}:${edges.length}`;

/** Where whatever sits on top of the canvas is, in the canvas's own pixels. */
function coveredBy(element: HTMLCanvasElement, what = '[data-over-graph]'): Rect[] {
  const wrap = element.parentElement;
  if (!wrap) return [];
  const { left, top } = element.getBoundingClientRect();
  return [...wrap.querySelectorAll(what)].map((over) => {
    const box = over.getBoundingClientRect();
    return {
      left: box.left - left,
      top: box.top - top,
      right: box.right - left,
      bottom: box.bottom - top,
    };
  });
}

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
  matcherFor = matcherByName,
}: GraphViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scope, setScope] = useState<Scope>('global');
  const latestNav = useLatest(nav);
  const latestActive = useLatest(activeRel);
  const [settings, setSettings] = useState(loadGraphSettings);
  const latestSettings = useLatest(settings);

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

  const [filter, setFilter] = useState('');
  const [applied, setApplied] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setApplied(filter), filter ? FILTER_DEBOUNCE_MS : 0);
    return () => clearTimeout(timer);
  }, [filter]);

  const matchedIds = useMemo(() => {
    const matches = matcherFor(applied);
    if (!matches) return null;
    // A note not written yet goes by the name it would have.
    return new Set(
      shownInputs
        .filter((input) => matches(input.ghost ? `${input.label}.md` : input.id))
        .map((input) => input.id),
    );
  }, [applied, matcherFor, shownInputs]);

  const legend = useMemo(
    () =>
      legendOf(
        inputs.filter((input) => !input.ghost).map((input) => input.id),
        groups,
      ),
    [inputs, groups],
  );

  const graph = useRef<GraphData | null>(null);
  const simulation = useRef<Simulation | null>(null);
  const view = useRef(START_VIEW);
  /** Where the view is headed; each frame takes it part of the way. */
  const target = useRef(START_VIEW);
  const hover = useRef<GraphNode | null>(null);
  const near = useRef<ReadonlySet<GraphNode>>(new Set());
  const dim = useRef(0);
  const matched = useRef<ReadonlySet<string> | null>(null);
  /** The filter's notes stay here as the filter fades, after it's been cleared. */
  const fadingMatched = useRef<ReadonlySet<string> | null>(null);
  const filterDim = useRef(0);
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
  const hasFitted = useRef(false);
  const schedule = useRef<() => void>(() => undefined);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext('2d');
    if (!context) return;

    colours.current = readColours(element);

    const aimAtFit = () => {
      const { width, height } = element.getBoundingClientRect();
      const nodes = graph.current?.nodes ?? [];
      const only = matched.current;
      // A settings panel comes and goes, and fitting around it would make the graph jump.
      const insets = insetsFrom(
        coveredBy(element, '[data-over-graph]:not([role="dialog"])'),
        width,
        height,
      );
      const fit = fitted(
        only ? nodes.filter(({ id }) => only.has(id)) : nodes,
        width,
        height,
        insets,
      );
      if (!fit) return;
      // Left alone when it's no different, or the frames asking would never stop.
      if (!sameView(fit, target.current)) target.current = fit;
      // The first fit is simply where it opens; only later ones have somewhere to glide from.
      if (!hasFitted.current) view.current = target.current;
      hasFitted.current = true;
    };

    const paint = () => {
      const data = graph.current;
      const palette = colours.current;
      if (!data || !palette) return;
      paintGraph(context, element, data, view.current, palette, {
        active: latestActive.current,
        hovered: hover.current,
        near: near.current,
        dim: dim.current,
        matched: fadingMatched.current,
        filterDim: filterDim.current,
        blocked: coveredBy(element),
        nodeSize: latestSettings.current.nodeSize,
        labelsFrom: latestSettings.current.labelsFrom,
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

      const filterTo = matched.current ? 1 : 0;
      const filtering = filterDim.current !== filterTo;
      if (filtering) {
        filterDim.current = isStill() ? filterTo : approach(filterDim.current, filterTo, elapsed);
        needsDraw.current = true;
      }
      if (!matched.current && filterDim.current === 0) fadingMatched.current = null;

      if (settling) {
        for (let i = 0; i < STEPS_PER_FRAME; i++) running.step();
        needsDraw.current = true;
      }

      // Until someone moves it themselves, it keeps everything in the window.
      if (fitPending.current) aimAtFit();
      const gliding = view.current !== target.current;
      if (gliding) {
        view.current = isStill() ? target.current : stepView(view.current, target.current, elapsed);
        needsDraw.current = true;
      }
      if (needsDraw.current) {
        needsDraw.current = false;
        paint();
      }
      // It stops asking for frames when there's nothing moving, so an idle graph costs nothing.
      if (settling || dimming || filtering || gliding) frame.current = requestAnimationFrame(tick);
      else lastFrame = 0;
    };
    schedule.current = () => {
      needsDraw.current = true;
      if (!frame.current) frame.current = requestAnimationFrame(tick);
    };

    // Added by hand because React's own listener can't stop a pinch zooming the whole page.
    const wheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      const box = element.getBoundingClientRect();
      fitPending.current = false;
      target.current = zoomedAt(
        target.current,
        event.clientX - box.left - box.width / 2,
        event.clientY - box.top - box.height / 2,
        wheelFactor(event),
      );
      schedule.current();
    };
    element.addEventListener('wheel', wheel, { passive: false });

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
      element.removeEventListener('wheel', wheel);
      resize.disconnect();
      theme.disconnect();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
    // The drawing reads what it needs through refs, so this is set up once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const layout = layoutFor(files);
    const firstTime = layout.placed.size === 0;
    const next = buildGraph(shownInputs, shownPairs, { nodes: [...layout.placed.values()] });
    const isSame =
      layout.shape === shapeOf(next) && next.nodes.every((node) => layout.placed.has(node.id));
    layout.shape = shapeOf(next);
    for (const node of next.nodes) layout.placed.set(node.id, node);

    // Saving a note or coming back to the graph changes nothing to lay out, so nothing should move.
    const heat = firstTime ? 1 : isSame ? (simulation.current?.heat ?? 0) : RESETTLE_HEAT;
    const running = new Simulation(next, heat, latestSettings.current);
    if (firstTime) running.warmUp(WARM_UP_MS);
    if (isStill()) {
      running.warmUp(firstTime ? STILL_WARM_UP_MS : WARM_UP_MS);
      running.heat = 0;
    }
    graph.current = next;
    simulation.current = running;
    hover.current = null;
    near.current = new Set();
    dim.current = 0;
    schedule.current();
    // files is only which vault's layout this is, and that doesn't change under a graph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownInputs, shownPairs]);

  useEffect(() => {
    fitPending.current = true;
    schedule.current();
  }, [scope]);

  useEffect(() => {
    saveGraphSettings(settings);
    const running = simulation.current;
    if (running) {
      const { linkLength, repel } = running.forces;
      running.forces = settings;
      if (linkLength !== settings.linkLength || repel !== settings.repel) {
        // Fitting to the window would scale it straight back, and it would look like nothing
        // happened. The fit button brings it back after.
        fitPending.current = false;
        running.wake(SLIDER_HEAT);
        if (isStill()) {
          running.warmUp(WARM_UP_MS);
          running.heat = 0;
        }
      }
    }
    schedule.current();
  }, [settings]);

  useEffect(() => {
    schedule.current();
  }, [activeRel]);

  const wasFiltered = useRef(false);
  useEffect(() => {
    matched.current = matchedIds;
    if (matchedIds) fadingMatched.current = matchedIds;
    if (matchedIds || wasFiltered.current) fitPending.current = true;
    wasFiltered.current = matchedIds !== null;
    schedule.current();
  }, [matchedIds]);

  const toWorld = (clientX: number, clientY: number) => {
    const element = canvas.current;
    const { x, y, scale } = view.current;
    const box = element?.getBoundingClientRect();
    return {
      x: (clientX - (box?.left ?? 0) - (box?.width ?? 0) / 2 - x) / scale,
      y: (clientY - (box?.top ?? 0) - (box?.height ?? 0) / 2 - y) / scale,
    };
  };

  /** Notes the filter leaves out are nearly gone, so they don't get in the way of a click. */
  const pickable = ({ id }: GraphNode) => !matched.current || matched.current.has(id);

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
      ? nodeAt(graph.current, spot.x, spot.y, 4 / view.current.scale, pickable, settings.nodeSize)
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
        // Under the hand, so no glide; it also takes over from any glide under way.
        target.current = {
          ...target.current,
          x: target.current.x + event.clientX - dragging.lastX,
          y: target.current.y + event.clientY - dragging.lastY,
        };
        view.current = target.current;
      }
      dragging.lastX = event.clientX;
      dragging.lastY = event.clientY;
      schedule.current();
      return;
    }
    const spot = toWorld(event.clientX, event.clientY);
    const over = graph.current
      ? nodeAt(graph.current, spot.x, spot.y, 4 / view.current.scale, pickable, settings.nodeSize)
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

  const noteCount = shownInputs.filter((input) => !input.ghost).length;
  const shownCount = shownInputs.filter(
    (input) => !input.ghost && matchedIds?.has(input.id),
  ).length;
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
      />
      {noteCount === 0 && !reading && !matchedIds && (
        <p className={styles.empty}>No notes to draw yet.</p>
      )}
      {matchedIds?.size === 0 && <p className={styles.empty}>No notes match this filter.</p>}
      {scope === 'local' && activeRel && shownInputs.length <= 1 && !reading && (
        <p className={`${styles.empty} ${styles.alone}`}>
          “{noteTitle(activeRel)}” has no links yet, so it’s on its own here.
        </p>
      )}
      <div className={styles.bar}>
        <div className={styles.filter} data-over-graph>
          <Search size={13} className={styles.filterIcon} />
          <input
            className={styles.filterInput}
            type="search"
            placeholder="Filter notes"
            aria-label="Filter the graph"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && filter) {
                event.stopPropagation();
                setFilter('');
              }
            }}
          />
          {filter && (
            <button
              type="button"
              className={styles.filterClear}
              aria-label="Clear filter"
              onClick={() => setFilter('')}
            >
              <X size={12} />
            </button>
          )}
        </div>
        <div className={styles.controls} data-over-graph>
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
              fitPending.current = true;
              schedule.current();
            }}
          >
            <Maximize2 size={13} />
          </button>
          <GraphSettings settings={settings} onChange={setSettings} />
        </div>
      </div>
      <GraphLegend
        entries={legend}
        filter={filter}
        onFilter={setFilter}
        onFold={() => schedule.current()}
      />
      <div className={styles.status} role="status" data-over-graph>
        {reading && <Spinner size={12} />}
        {matchedIds ? `${shownCount} of ` : ''}
        {noteCount} {noteCount === 1 ? 'note' : 'notes'}
        {reading ? ', still reading links' : ''}
      </div>
    </div>
  );
}
