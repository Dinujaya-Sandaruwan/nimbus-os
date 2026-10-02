/**
 * Over the Program monitor's picture: the mask picked in Effect Controls,
 * outlined where it falls through its clip's Motion. With the Selection
 * tool, dragging a point reshapes it (a box's corner resizes the box),
 * dragging inside moves it, clicking a free-drawn mask's edge adds a
 * point there to drag, and Ctrl- or Alt-clicking a point removes it. The
 * path is set, or keyframed when animated, at the playhead.
 *
 * After Create Free Draw Bezier, whatever the tool, clicks on the picture
 * lay down a new mask's points instead: clicking the first point again,
 * double-clicking or pressing Enter makes the mask, and Escape stops.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { addMask, dragMaskPath } from '../../shared/commands/effects';
import type { Sequence } from '../../shared/model/types';
import { useMontage, useMontageStore } from '../../shared/store/store';
import {
  clipMatrix,
  drawnPath,
  flatPath,
  maskMoved,
  pointAdded,
  pointDragged,
  pointRemoved,
  shownMask,
  type Point,
} from './masks';
import styles from './Monitor.module.css';
import { useWidth } from './useWidth';

/** Handle size, and how near a click must be, in screen pixels. */
const HANDLE = 8;
/** How far the pointer moves before a press inside the mask drags it. */
const SLOP = 3;

const NO_POINTS: Point[] = [];

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function MaskOverlay({ sequence }: { sequence: Sequence }) {
  const store = useMontageStore();
  const tool = useMontage((s) => s.tool);
  const project = useMontage((s) => s.project);
  const playhead = useMontage((s) => s.views[sequence.id]?.playhead ?? 0);
  const playing = useMontage((s) => s.playback?.monitor === 'program');
  const picked = useMontage((s) => s.selectedMask);
  const drawing = useMontage((s) => s.drawingMask);
  const root = useRef<HTMLDivElement>(null);
  const width = useWidth(root);
  const gesture = useRef<((to: Point) => void) | null>(null);

  const shown = useMemo(
    () =>
      picked && tool === 'selection' && !playing
        ? shownMask(project, sequence, playhead, picked)
        : null,
    [picked, tool, playing, project, sequence, playhead],
  );

  // Where the clip being masked is on the picture; drawing waits while it isn't.
  const matrix = useMemo(
    () => (drawing && !playing ? clipMatrix(project, sequence, playhead, drawing.clipId) : null),
    [drawing, playing, project, sequence, playhead],
  );
  const drawFor = matrix && drawing ? `${drawing.clipId}/${drawing.effectId}` : null;
  // The points so far, in sequence pixels; drawing for another effect, or stopping, drops them.
  const [draft, setDraft] = useState<Point[]>(NO_POINTS);
  const [draftFor, setDraftFor] = useState(drawFor);
  const [cursor, setCursor] = useState<Point | null>(null);
  if (draftFor !== drawFor) {
    setDraftFor(drawFor);
    setDraft(NO_POINTS);
  }

  /** Makes the drawn mask, if it has enough points. */
  const closePath = () => {
    const path = matrix && drawnPath(draft, matrix);
    if (drawing && path) addMask(store, drawing.clipId, drawing.effectId, 'path', path);
    setDraft(NO_POINTS);
  };

  useEffect(() => {
    if (!draft.length || !drawing || !matrix) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      const path = event.key === 'Enter' && drawnPath(draft, matrix);
      if (path) addMask(store, drawing.clipId, drawing.effectId, 'path', path);
      else store.getState().set({ drawingMask: null });
      setDraft(NO_POINTS);
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, [draft, drawing, matrix, store]);

  const k = width / sequence.width;
  const handle = HANDLE / Math.max(k, 1e-6);

  const pointOf = (event: React.PointerEvent): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) / rect.width) * sequence.width,
      ((event.clientY - rect.top) / rect.height) * sequence.height,
    ];
  };

  /** A click while drawing: a point, or clicking the first point again makes the mask. */
  const onDrawDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    // The graphics overlay underneath would pick a clip instead.
    event.stopPropagation();
    event.preventDefault();
    const at = pointOf(event);
    const [first] = draft;
    const last = draft.at(-1);
    if (first && draft.length >= 3 && distance(first, at) * k <= HANDLE) closePath();
    // The second click of a double-click, which makes the mask.
    else if (!last || distance(last, at) * k >= SLOP) setDraft([...draft, at]);
  };

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || !shown) return;
    const part = event.target instanceof Element ? event.target : null;
    const kind = part?.getAttribute('data-part');
    if (!part || !kind) return;
    // The graphics overlay underneath would pick a clip instead.
    event.stopPropagation();
    event.preventDefault();
    const at = pointOf(event);
    const index = Number(part.getAttribute('data-index'));
    part.setPointerCapture(event.pointerId);
    let edit: ((path: readonly number[]) => void) | null = null;
    const change = (label: string) => (edit ??= dragMaskPath(store, shown.ref, label));

    if (kind === 'point' && (event.ctrlKey || event.metaKey || event.altKey)) {
      const fewer = pointRemoved(shown, index);
      if (fewer) change('Delete Vertex')(flatPath(fewer));
      return;
    }
    if (kind === 'point') {
      gesture.current = (to) => {
        const next = pointDragged(shown, index, to);
        if (next) change('Change Mask Path')(flatPath(next));
      };
    } else if (kind === 'edge') {
      const added = pointAdded(shown, at, HANDLE / k);
      if (!added) return;
      change('Add Vertex')(flatPath(added.path));
      const after = { ...shown, path: added.path };
      gesture.current = (to) => {
        const next = pointDragged(after, added.index, to);
        if (next) change('Add Vertex')(flatPath(next));
      };
    } else {
      gesture.current = (to) => {
        // A click inside only keeps the mask picked.
        if (!edit && Math.hypot(to[0] - at[0], to[1] - at[1]) * k < SLOP) return;
        const next = maskMoved(shown, at, to);
        if (next) change('Change Mask Path')(flatPath(next));
      };
    }
  };

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    gesture.current?.(pointOf(event));
  };

  const onPointerUp = () => {
    gesture.current = null;
  };

  const points = (list: readonly Point[]) => list.map((p) => p.join(',')).join(' ');

  if (matrix && width > 0)
    return (
      <div ref={root} className={styles.masks}>
        <svg
          className={styles.maskDraw}
          viewBox={`0 0 ${String(sequence.width)} ${String(sequence.height)}`}
          preserveAspectRatio="none"
          aria-label="Draw a mask"
          onPointerDown={onDrawDown}
          onPointerMove={(event) => {
            setCursor(pointOf(event));
          }}
          onPointerLeave={() => {
            setCursor(null);
          }}
          onDoubleClick={closePath}
        >
          {draft.length > 0 && (
            <polygon
              className={styles.penPath}
              points={points([...draft, ...(cursor ? [cursor] : [])])}
            />
          )}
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
        </svg>
      </div>
    );

  return (
    <div ref={root} className={styles.masks}>
      {shown && width > 0 && (
        <svg
          viewBox={`0 0 ${String(sequence.width)} ${String(sequence.height)}`}
          preserveAspectRatio="none"
          aria-label="Mask"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <polygon className={styles.maskArea} data-part="area" points={points(shown.outline)} />
          {shown.shape === 'path' && (
            <polygon className={styles.maskEdge} data-part="edge" points={points(shown.outline)}>
              <title>Click to add a point</title>
            </polygon>
          )}
          {shown.handles.map(([x, y], i) => (
            <rect
              key={i}
              className={styles.maskPoint}
              data-part="point"
              data-index={i}
              x={x - handle / 2}
              y={y - handle / 2}
              width={handle}
              height={handle}
            />
          ))}
        </svg>
      )}
    </div>
  );
}
