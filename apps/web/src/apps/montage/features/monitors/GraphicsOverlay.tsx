/**
 * Over the Program monitor's picture: boxes around the selected graphic's
 * layers, which the Selection tool picks, moves and scales by their
 * corners; the selected clip's Motion box, which it moves, scales by the
 * corners and turns from just outside them, and clicking a picture
 * selects its clip; the Type tool, which types new text where it's clicked or
 * edits the text clicked on, in a field lined up with the text drawn; and
 * the Rectangle and Ellipse tools, which draw shapes; and the Pen tool,
 * which draws a path a click at a time, closed by clicking its first point,
 * double-clicking or Enter (Escape drops it).
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { dragEffect } from '../../shared/commands/effects';
import {
  dragLayer,
  EDIT_TEXT,
  NEW_TEXT,
  newPathLayer,
  newShapeLayer,
  newTextLayer,
  typeText,
} from '../../shared/commands/graphics';
import {
  findLayer,
  graphicDelta,
  graphicsAt,
  layerAnchor,
  layerAt,
  layerToSequence,
  selectedGraphic,
  textPreview,
  type LayerRef,
  type PlacedGraphic,
} from '../../shared/graphics/scene';
import { vec, type Values } from '../../shared/effects/types';
import { expandSelection } from '../../shared/model/lookup';
import type { Sequence } from '../../shared/model/types';
import { multiply, type Matrix } from '../../shared/render/layers';
import { useMontage, useMontageStore } from '../../shared/store/store';
import styles from './Monitor.module.css';
import {
  handleAt,
  motionAt,
  motionBoxes,
  moved,
  rotation,
  scaled,
  turned,
  type MotionBox,
  type MotionHandle,
} from './motion';
import { TypeField } from './TypeField';
import { useWidth } from './useWidth';

interface Editing {
  /** Which click started it, so the field keeps its caret as the layer is made. */
  id: number;
  /** The layer typed into; null until the first letter makes it. */
  ref: LayerRef | null;
  /** Where a new layer goes, in sequence pixels. */
  at: [number, number];
  /** The History step the typing makes, and whether it's been made yet. */
  label: string;
  started: boolean;
  /** Whether the graphic is new, so it's named after what's typed. */
  rename: boolean;
}

type Point = [number, number];

/** A drag under way on the picture. */
type Gesture =
  | {
      kind: 'move';
      graphic: PlacedGraphic;
      ref: LayerRef;
      from: Point;
      position: Point;
      /** Set once the pointer has gone far enough to count as a drag, not a click. */
      edit?: (value: Point) => void;
    }
  | {
      kind: 'scale';
      ref: LayerRef;
      anchor: Point;
      distance: number;
      scale: number;
      edit: (value: number) => void;
    }
  | { kind: 'draw'; shape: 'rectangle' | 'ellipse'; from: Point }
  | {
      kind: 'motion';
      update: (at: Point, shift: boolean) => void;
      /** Called when the pointer lifts. */
      end: () => void;
    };

/** How far, in screen pixels, the pointer goes before a press is a drag. */
const SLOP = 3;
/** How near, in screen pixels, a press must be to a corner to scale by it. */
const HANDLE = 8;

const round = (value: number) => Math.round(value * 10) / 10;

const NO_POINTS: Point[] = [];

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const HANDLE_NAMES = { move: 'Position', scale: 'Scale', rotate: 'Rotation' } as const;

function motionCursor(handle: MotionHandle | null): string | undefined {
  if (!handle) return undefined;
  if (handle.kind === 'move') return 'move';
  if (handle.kind === 'rotate') return 'grab';
  return handle.corner % 2 ? 'nesw-resize' : 'nwse-resize';
}

/** The box from `from` to `to`, square if `square`, as its two corners. */
function drawnBox(from: Point, to: Point, square: boolean): [Point, Point] {
  if (!square) return [from, to];
  const side = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
  return [
    from,
    [
      from[0] + side * Math.sign(to[0] - from[0] || 1),
      from[1] + side * Math.sign(to[1] - from[1] || 1),
    ],
  ];
}

export function GraphicsOverlay({ sequence }: { sequence: Sequence }) {
  const store = useMontageStore();
  const tool = useMontage((s) => s.tool);
  const project = useMontage((s) => s.project);
  const playhead = useMontage((s) => s.views[sequence.id]?.playhead ?? 0);
  const playing = useMontage((s) => s.playback?.monitor === 'program');
  const selectedClips = useMontage((s) => s.selectedClips);
  const selectedLayer = useMontage((s) => s.selectedLayer);
  const root = useRef<HTMLDivElement>(null);
  const width = useWidth(root);
  const [session, setEditing] = useState<Editing | null>(null);
  const clicks = useRef(0);
  const gesture = useRef<Gesture | null>(null);
  const [drawing, setDrawing] = useState<[Point, Point] | null>(null);
  const [hover, setHover] = useState<MotionHandle | null>(null);
  const typing = tool === 'type' && !playing;
  const shaping = (tool === 'rectangle' || tool === 'ellipse') && !playing;
  const penning = tool === 'pen' && !playing;
  // Leaving the Type tool, or playing, ends the typing.
  const editing = typing ? session : null;
  // The Pen tool's path so far; leaving the tool, or playing, drops it.
  const [pen, setPen] = useState<Point[]>(NO_POINTS);
  const [penFor, setPenFor] = useState(penning);
  const [cursor, setCursor] = useState<Point | null>(null);
  if (penFor !== penning) {
    setPenFor(penning);
    setPen(NO_POINTS);
  }
  const draft = penning ? pen : NO_POINTS;

  useEffect(() => {
    if (!draft.length) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Enter') newPathLayer(store, draft);
      setPen(NO_POINTS);
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, [draft, store]);

  const graphics = useMemo(
    () => (playing ? [] : graphicsAt(project, sequence, playhead)),
    [playing, project, sequence, playhead],
  );

  const boxes = useMemo(
    () => (playing || tool !== 'selection' ? [] : motionBoxes(project, sequence, playhead)),
    [playing, tool, project, sequence, playhead],
  );

  const k = width / sequence.width;
  const screen: Matrix = [k, 0, 0, k, 0, 0];
  const selected = selectedGraphic(graphics, selectedClips);
  const motionBox = boxes.find((box) => selectedClips.includes(box.clip.id)) ?? null;
  // The Selection tool only takes clicks while there's a picture to pick.
  const active =
    typing ||
    shaping ||
    penning ||
    (tool === 'selection' && (graphics.length > 0 || boxes.length > 0));

  let field: { values: Values; matrix: Matrix } | null = null;
  if (editing?.ref) {
    const found = findLayer(graphics, editing.ref);
    if (found)
      field = { values: found.layer.values, matrix: layerToSequence(found.graphic, found.layer) };
  } else if (editing) {
    field = textPreview(selected, sequence, editing.at);
  }

  const type = (text: string) => {
    if (!editing) return;
    if (!editing.ref) {
      const ref = newTextLayer(store, editing.at, text);
      if (ref) setEditing({ ...editing, ref, started: true });
      return;
    }
    typeText(store, editing.ref, text, {
      label: editing.label,
      amend: editing.started,
      rename: editing.rename,
    });
    if (!editing.started) setEditing({ ...editing, started: true });
  };

  const pointOf = (event: React.PointerEvent | React.MouseEvent): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) / rect.width) * sequence.width,
      ((event.clientY - rect.top) / rect.height) * sequence.height,
    ];
  };

  const edit = (ref: LayerRef, at: Point) => {
    store.getState().set({ selectedClips: [ref.clipId], selectedLayer: ref });
    setEditing({ id: ++clicks.current, ref, at, label: EDIT_TEXT, started: false, rename: false });
  };

  const typeAt = (at: Point) => {
    const hit = layerAt(graphics, at, 'graphic-text');
    if (hit) edit(hit, at);
    else
      setEditing({
        id: ++clicks.current,
        ref: null,
        at,
        label: NEW_TEXT,
        started: false,
        rename: true,
      });
  };

  /**
   * Starts dragging a clip's Motion box by `handle`, from `at`; `onClick`
   * runs instead if the pointer lifts without moving it.
   */
  const dragMotion = (box: MotionBox, handle: MotionHandle, at: Point, onClick?: () => void) => {
    let change: ((values: Record<string, number | readonly number[]>) => void) | null = null;
    const start = () =>
      (change ??= dragEffect(
        store,
        box.clip.id,
        box.motion.id,
        `Change ${HANDLE_NAMES[handle.kind]}`,
      ));
    let last = at;
    let turn = 0;
    gesture.current = {
      kind: 'motion',
      update: (to, shift) => {
        if (handle.kind === 'move') {
          // A click on the picture only selects it.
          if (!change && Math.hypot(to[0] - at[0], to[1] - at[1]) * k < SLOP) return;
          start()({ position: moved(box, at, to, shift) });
        } else if (handle.kind === 'scale') {
          start()(scaled(box, at, to));
        } else {
          turn += turned(box.position, last, to);
          last = to;
          start()({ rotation: rotation(box, turn, shift) });
        }
      },
      end: () => {
        if (!change) onClick?.();
      },
    };
  };

  /**
   * Selects the clip whose picture is under `at`, with its links, and
   * starts moving it. Inside the selected clip's box a drag moves that
   * clip, even under another, while a click picks the one on top.
   */
  const pickPicture = (at: Point): boolean => {
    const top = motionAt(boxes, at);
    const kept = motionBox && handleAt(motionBox, at, 0) ? motionBox : null;
    const box = kept ?? top;
    if (!box) return false;
    const choose = (picked: MotionBox) => {
      const state = store.getState();
      if (!state.selectedClips.includes(picked.clip.id))
        state.set({
          selectedClips: expandSelection(sequence, [picked.clip.id], state.linkedSelection),
        });
    };
    if (!kept) choose(box);
    const click = top && top.clip.id !== box.clip.id ? top : null;
    dragMotion(
      box,
      { kind: 'move' },
      at,
      click
        ? () => {
            choose(click);
          }
        : undefined,
    );
    return true;
  };

  /**
   * Picks the layer or picture under `at`, or scales or turns the picked
   * one by a corner, and starts dragging it.
   */
  const select = (at: Point) => {
    const found = findLayer(graphics, selectedLayer);
    const reach = HANDLE / k;
    const corner = found?.layer.corners.some(
      (c) => Math.hypot(c[0] - at[0], c[1] - at[1]) <= reach,
    );
    if (found && selectedLayer && corner) {
      const anchor = layerAnchor(found.graphic, found.layer);
      const distance = Math.hypot(at[0] - anchor[0], at[1] - anchor[1]);
      if (distance > 0) {
        const scale = typeof found.layer.values.scale === 'number' ? found.layer.values.scale : 100;
        const change = dragLayer(store, selectedLayer, 'scale', 'Scale');
        gesture.current = {
          kind: 'scale',
          ref: selectedLayer,
          anchor,
          distance,
          scale,
          edit: change,
        };
        return;
      }
    }
    const handle = motionBox && handleAt(motionBox, at, HANDLE / k);
    if (motionBox && handle && handle.kind !== 'move') {
      dragMotion(motionBox, handle, at);
      return;
    }
    const hit = layerAt(graphics, at);
    const layer = findLayer(graphics, hit);
    if (!hit || !layer) {
      if (store.getState().selectedLayer) store.getState().set({ selectedLayer: null });
      pickPicture(at);
      return;
    }
    store.getState().set({ selectedClips: [hit.clipId], selectedLayer: hit });
    const middle = [layer.graphic.width / 2, layer.graphic.height / 2];
    const [x = 0, y = 0] = vec(layer.layer.values, 'position', middle);
    gesture.current = {
      kind: 'move',
      graphic: layer.graphic,
      ref: hit,
      from: at,
      position: [x, y],
    };
  };

  /** Makes the Pen tool's path a shape layer, if it has enough points, and starts afresh. */
  const closePath = () => {
    newPathLayer(store, draft);
    setPen(NO_POINTS);
  };

  /** A Pen tool click: a point, or clicking the first point again closes the path. */
  const penAt = (at: Point) => {
    const [first] = draft;
    const last = draft.at(-1);
    if (first && draft.length >= 3 && distance(first, at) * k <= HANDLE) closePath();
    // The second click of a double-click, which closes it.
    else if (!last || distance(last, at) * k >= SLOP) setPen([...draft, at]);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !active) return;
    // Keeps a text field from losing focus to the overlay; a new one takes it.
    event.preventDefault();
    const at = pointOf(event);
    if (penning) {
      penAt(at);
      return;
    }
    if (typing) {
      typeAt(at);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    // A click off the picked mask puts it down, as in Premiere.
    if (store.getState().selectedMask) store.getState().set({ selectedMask: null });
    if (shaping) {
      gesture.current = { kind: 'draw', shape: tool, from: at };
      return;
    }
    select(at);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const now = gesture.current;
    if (!now && draft.length) setCursor(pointOf(event));
    if (!now) {
      const over = motionBox && handleAt(motionBox, pointOf(event), HANDLE / k);
      if (motionCursor(over ?? null) !== motionCursor(hover)) setHover(over ?? null);
      return;
    }
    const at = pointOf(event);
    if (now.kind === 'motion') {
      now.update(at, event.shiftKey);
    } else if (now.kind === 'draw') {
      setDrawing(drawnBox(now.from, at, event.shiftKey));
    } else if (now.kind === 'scale') {
      const distance = Math.hypot(at[0] - now.anchor[0], at[1] - now.anchor[1]);
      now.edit(round((now.scale * distance) / now.distance));
    } else {
      const shift: Point = [at[0] - now.from[0], at[1] - now.from[1]];
      if (!now.edit && Math.hypot(...shift) * k < SLOP) return;
      const delta = graphicDelta(now.graphic, shift);
      if (!delta) return;
      now.edit ??= dragLayer(store, now.ref, 'position', 'Position');
      now.edit([round(now.position[0] + delta[0]), round(now.position[1] + delta[1])]);
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const now = gesture.current;
    gesture.current = null;
    setDrawing(null);
    if (now?.kind === 'motion') now.end();
    if (now?.kind !== 'draw') return;
    const [from, to] = drawnBox(now.from, pointOf(event), event.shiftKey);
    // A click, rather than a drag, draws nothing.
    if (Math.abs(to[0] - from[0]) * k < SLOP || Math.abs(to[1] - from[1]) * k < SLOP) return;
    newShapeLayer(store, now.shape, from, to);
  };

  const onDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (penning) closePath();
    if (tool !== 'selection' || playing) return;
    const at = pointOf(event);
    const hit = layerAt(graphics, at, 'graphic-text');
    if (!hit) return;
    // As in Premiere, double-clicking text switches to the Type tool to edit it.
    store.getState().setTool('type');
    edit(hit, at);
  };

  const boxed = tool === 'selection' || tool === 'type' ? (selected?.layers ?? []) : [];
  const shownMotion = active && tool === 'selection' ? motionBox : null;
  const picked = selectedLayer?.clipId === selected?.clip.id ? selectedLayer?.effectId : undefined;
  const handles = tool === 'selection' ? boxed.find((l) => l.effect.id === picked)?.corners : null;
  const handle = HANDLE / Math.max(k, 1e-6);

  return (
    <div
      ref={root}
      className={styles.graphics}
      data-tool={active ? tool : undefined}
      style={{ cursor: shownMotion ? motionCursor(hover) : undefined }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
    >
      {(boxed.length > 0 || drawing || shownMotion || draft.length > 0) && (
        <svg
          className={styles.layerBoxes}
          viewBox={`0 0 ${String(sequence.width)} ${String(sequence.height)}`}
          preserveAspectRatio="none"
        >
          {shownMotion && (
            <g className={styles.motionBox}>
              <polygon points={shownMotion.corners.map((p) => p.join(',')).join(' ')} data-picked />
              {shownMotion.corners.map(([x, y], i) => (
                <rect
                  key={i}
                  className={styles.layerHandle}
                  data-corner={i}
                  x={x - handle / 2}
                  y={y - handle / 2}
                  width={handle}
                  height={handle}
                />
              ))}
              <circle
                className={styles.motionAnchor}
                cx={shownMotion.position[0]}
                cy={shownMotion.position[1]}
                r={handle / 2}
              />
            </g>
          )}
          {boxed.map((layer) => (
            <polygon
              key={layer.effect.id}
              points={layer.corners.map((p) => p.join(',')).join(' ')}
              data-picked={layer.effect.id === picked || undefined}
            />
          ))}
          {handles?.map(([x, y], i) => (
            <rect
              key={i}
              className={styles.layerHandle}
              data-corner={i}
              x={x - handle / 2}
              y={y - handle / 2}
              width={handle}
              height={handle}
            />
          ))}
          {draft.length > 0 && (
            <g>
              <polygon
                className={styles.penPath}
                points={[...draft, ...(cursor ? [cursor] : [])].map((p) => p.join(',')).join(' ')}
              />
              {draft.map(([x, y], i) => (
                <rect
                  key={i}
                  className={styles.penPoint}
                  data-closes={(i === 0 && draft.length >= 3) || undefined}
                  x={x - handle / 2}
                  y={y - handle / 2}
                  width={handle}
                  height={handle}
                />
              ))}
            </g>
          )}
          {drawing &&
            (tool === 'ellipse' ? (
              <ellipse
                className={styles.drawnShape}
                cx={(drawing[0][0] + drawing[1][0]) / 2}
                cy={(drawing[0][1] + drawing[1][1]) / 2}
                rx={Math.abs(drawing[1][0] - drawing[0][0]) / 2}
                ry={Math.abs(drawing[1][1] - drawing[0][1]) / 2}
              />
            ) : (
              <rect
                className={styles.drawnShape}
                x={Math.min(drawing[0][0], drawing[1][0])}
                y={Math.min(drawing[0][1], drawing[1][1])}
                width={Math.abs(drawing[1][0] - drawing[0][0])}
                height={Math.abs(drawing[1][1] - drawing[0][1])}
              />
            ))}
        </svg>
      )}
      {field && width > 0 && (
        <TypeField
          key={editing?.id}
          values={field.values}
          matrix={multiply(screen, field.matrix)}
          onType={type}
          onDone={() => {
            // A click elsewhere may already have started the next one.
            const done = editing?.id;
            setEditing((current) => (current?.id === done ? null : current));
          }}
        />
      )}
    </div>
  );
}
