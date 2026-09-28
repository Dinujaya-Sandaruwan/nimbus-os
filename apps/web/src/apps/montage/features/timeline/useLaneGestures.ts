/**
 * Pointer handling on the timeline lanes, tool by tool: selecting and
 * dragging clips, trimming their edges, the razor, track select, slip,
 * slide, marquee selection, the Hand and Zoom tools. Drags show their
 * result live and commit it as one step on release.
 */
import { useRef, useState } from 'react';

import { splitClipsAt, splitTracksAt } from '../../shared/edit/points';
import { putSequence } from '../../shared/edit/sequence';
import { clipEnd, expandSelection, findClip } from '../../shared/model/lookup';
import type { Edge } from '../../shared/edit/trim';
import type { Id, Sequence } from '../../shared/model/types';
import { useMontageStore, type SequenceView } from '../../shared/store/store';
import type { ToolId } from '../../shared/store/tools';
import { formatTimecode } from '../../shared/time';
import { frameAtX, frameUnderX, zoomAround } from './geometry';
import { dragEdges, dragLabel, dragResult, type ClipDrag, type TrimTool } from './gestures';
import { rowAt, tracksBetween, type RowLayout } from './rows';
import { clipsInRange, trackSelect } from './selection';
import { SNAP_PIXELS, snapDelta, snapTargets } from './snap';

/** How close to a clip's end, in pixels, the pointer trims instead of moving. */
const EDGE_PIXELS = 7;
/** How far the pointer moves before a press becomes a drag. */
const DRAG_PIXELS = 3;

export interface LaneOverlay {
  /** The sequence as the drag would leave it. */
  preview: Sequence | null;
  snapAt: number | null;
  marquee: { x: number; y: number; width: number; height: number } | null;
  readout: { x: number; y: number; text: string } | null;
}

const NO_OVERLAY: LaneOverlay = { preview: null, snapAt: null, marquee: null, readout: null };

type Gesture =
  | {
      kind: 'clip';
      drag: ClipDrag | null;
      clipId: Id;
      wasSelected: boolean;
      startRow: number;
    }
  | { kind: 'marquee'; base: Id[] }
  | { kind: 'hand'; scroll: number; scrollTop: number; clientX: number; clientY: number };

interface Press {
  gesture: Gesture;
  x: number;
  y: number;
  moved: boolean;
}

const TRIM_TOOLS: Partial<Record<ToolId, TrimTool>> = {
  selection: 'trim',
  ripple: 'ripple',
  rolling: 'roll',
  'rate-stretch': 'stretch',
};

interface Options {
  sequence: Sequence;
  view: SequenceView;
  layout: RowLayout;
  /** The element that scrolls the rows vertically. */
  body: React.RefObject<HTMLDivElement | null>;
}

export function useLaneGestures({ sequence, view, layout, body }: Options) {
  const store = useMontageStore();
  const [overlay, setOverlay] = useState<LaneOverlay>(NO_OVERLAY);
  const press = useRef<Press | null>(null);

  const local = (event: React.PointerEvent | React.MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const select = (ids: readonly Id[], links = true) => {
    const state = store.getState();
    state.set({ selectedClips: expandSelection(sequence, ids, links && state.linkedSelection) });
  };

  /** The clips a trim of `clipId`'s `edge` takes along: linked clips sharing that edge. */
  const trimmed = (clipId: Id, edge: Edge, alone: boolean): Id[] => {
    const ref = findClip(sequence, clipId);
    if (!ref) return [];
    const at = edge === 'start' ? ref.clip.start : clipEnd(ref.clip);
    const linked = alone
      ? [clipId]
      : expandSelection(sequence, [clipId], store.getState().linkedSelection);
    return linked.filter((id) => {
      const other = findClip(sequence, id)?.clip;
      return other && (edge === 'start' ? other.start : clipEnd(other)) === at;
    });
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const state = store.getState();
    const { x, y } = local(event);
    const clipElement = (event.target as HTMLElement).closest<HTMLElement>('[data-clip]');
    const ref = clipElement?.dataset.clip ? findClip(sequence, clipElement.dataset.clip) : null;
    const tool = state.tool;
    const start = (gesture: Gesture) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = { gesture, x, y, moved: false };
    };

    if (tool === 'hand') {
      start({
        kind: 'hand',
        scroll: view.scroll,
        scrollTop: body.current?.scrollTop ?? 0,
        clientX: event.clientX,
        clientY: event.clientY,
      });
      return;
    }
    if (tool === 'zoom') {
      state.updateView(sequence.id, zoomAround(view, event.altKey ? 0.5 : 2, x));
      return;
    }
    if (tool === 'razor') {
      if (!ref || ref.track.locked) return;
      let frame = frameAtX(x, view);
      if (state.snapping) {
        const near = snapDelta([frame], 0, [view.playhead], SNAP_PIXELS / view.zoom);
        frame += near.delta;
      }
      const next = event.shiftKey
        ? splitTracksAt(sequence, frame, new Set(layout.rows.map((r) => r.track.id)))
        : splitClipsAt(
            sequence,
            frame,
            expandSelection(sequence, [ref.clip.id], state.linkedSelection),
          );
      state.commit('Razor', putSequence(state.project, next));
      return;
    }
    if (tool === 'track-select-forward' || tool === 'track-select-backward') {
      const row = layout.rows[rowAt(layout, y)];
      const ids = trackSelect(
        sequence,
        frameUnderX(x, view),
        event.shiftKey && row ? row.track.id : null,
        tool === 'track-select-forward' ? 'forward' : 'backward',
      );
      select(ids);
      const picked = store.getState().selectedClips;
      const first = picked.map((id) => findClip(sequence, id)).find((r) => r !== null);
      if (!first) return;
      const drag: ClipDrag = {
        kind: 'move',
        ids: picked,
        grabbed: first.track.kind,
        mode: 'overwrite',
        copy: false,
      };
      start({
        kind: 'clip',
        drag,
        clipId: first.clip.id,
        wasSelected: true,
        startRow: rowAt(layout, y),
      });
      return;
    }

    if (!ref) {
      const base = event.shiftKey ? state.selectedClips : [];
      if (!event.shiftKey) state.set({ selectedClips: [] });
      start({ kind: 'marquee', base });
      return;
    }

    const clip = ref.clip;
    const left = clip.start * view.zoom - view.scroll;
    const right = clipEnd(clip) * view.zoom - view.scroll;
    const zone = Math.min(EDGE_PIXELS, (right - left) / 3);
    const edge: Edge | null = x - left <= zone ? 'start' : right - x <= zone ? 'end' : null;
    const trimTool = TRIM_TOOLS[tool];
    const wasSelected = state.selectedClips.includes(clip.id);
    const startRow = rowAt(layout, y);

    if (edge && trimTool && !ref.track.locked) {
      // Ctrl turns a Selection tool trim into a ripple trim, as in Premiere.
      const kind = trimTool === 'trim' && event.ctrlKey ? 'ripple' : trimTool;
      const ids = trimmed(clip.id, edge, event.altKey);
      start({
        kind: 'clip',
        drag: { kind: 'trim', tool: kind, ids, edge },
        clipId: clip.id,
        wasSelected,
        startRow,
      });
      return;
    }

    if (event.shiftKey) {
      const group = expandSelection(sequence, [clip.id], state.linkedSelection && !event.altKey);
      const next = wasSelected
        ? state.selectedClips.filter((id) => !group.includes(id))
        : [...state.selectedClips, ...group];
      state.set({ selectedClips: next });
      return;
    }
    if (!wasSelected) select([clip.id], !event.altKey);
    const ids = store.getState().selectedClips;
    let drag: ClipDrag | null = null;
    if (!ref.track.locked) {
      if (tool === 'slip') drag = { kind: 'slip', ids };
      else if (tool === 'slide') drag = { kind: 'slide', ids };
      else drag = { kind: 'move', ids, grabbed: ref.track.kind, mode: 'overwrite', copy: false };
    }
    start({ kind: 'clip', drag, clipId: clip.id, wasSelected, startRow });
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = press.current;
    if (!current) return;
    const { x, y } = local(event);
    const dx = x - current.x;
    const dy = y - current.y;
    if (!current.moved && Math.hypot(dx, dy) < DRAG_PIXELS) return;
    current.moved = true;
    const { gesture } = current;
    const state = store.getState();

    if (gesture.kind === 'hand') {
      // Client coordinates: the lanes themselves move as the body scrolls.
      state.updateView(sequence.id, {
        scroll: Math.max(0, gesture.scroll - (event.clientX - gesture.clientX)),
      });
      body.current?.scrollTo({ top: gesture.scrollTop - (event.clientY - gesture.clientY) });
      return;
    }

    if (gesture.kind === 'marquee') {
      const from = Math.min(current.x, x);
      const to = Math.max(current.x, x);
      const tracks = tracksBetween(layout, current.y, y);
      const inside = clipsInRange(sequence, frameUnderX(from, view), frameAtX(to, view), tracks);
      state.set({
        selectedClips: expandSelection(
          sequence,
          [...gesture.base, ...inside],
          state.linkedSelection,
        ),
      });
      setOverlay({
        ...NO_OVERLAY,
        marquee: { x: from, y: Math.min(current.y, y), width: to - from, height: Math.abs(dy) },
      });
      return;
    }

    const drag = gesture.drag;
    if (!drag) return;
    const live: ClipDrag =
      drag.kind === 'move'
        ? { ...drag, copy: event.altKey, mode: event.ctrlKey ? 'insert' : 'overwrite' }
        : drag;
    let frames = Math.round(dx / view.zoom);
    let snapAt: number | null = null;
    if (state.snapping) {
      const targets = snapTargets(sequence, view.playhead, new Set(drag.ids));
      const snapped = snapDelta(
        dragEdges(sequence, live),
        frames,
        targets,
        SNAP_PIXELS / view.zoom,
      );
      frames = snapped.delta;
      snapAt = snapped.at;
    }
    const rows = live.kind === 'move' ? rowAt(layout, y) - gesture.startRow : 0;
    const result = dragResult(state.project, sequence, live, frames, rows);
    const sign = result.frames < 0 ? '-' : '+';
    setOverlay({
      ...NO_OVERLAY,
      preview: result.sequence,
      snapAt,
      readout: {
        x,
        y: y + 18,
        text: `${sign}${formatTimecode(Math.abs(result.frames), sequence.rate)}`,
      },
    });
    current.gesture = { ...gesture, drag: live };
  };

  const finish = (event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const current = press.current;
    press.current = null;
    if (!current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    const { gesture } = current;
    const state = store.getState();
    setOverlay(NO_OVERLAY);
    if (cancelled || gesture.kind !== 'clip') return;
    if (!current.moved) {
      // Clicking one of several selected clips selects just that one.
      if (gesture.wasSelected && gesture.drag?.kind !== 'trim')
        select([gesture.clipId], !event.altKey);
      return;
    }
    if (!gesture.drag) return;
    const { x, y } = local(event);
    // Recompute from the final position so the commit matches what was shown.
    let frames = Math.round((x - current.x) / view.zoom);
    if (state.snapping) {
      const targets = snapTargets(sequence, view.playhead, new Set(gesture.drag.ids));
      frames = snapDelta(
        dragEdges(sequence, gesture.drag),
        frames,
        targets,
        SNAP_PIXELS / view.zoom,
      ).delta;
    }
    const rows = gesture.drag.kind === 'move' ? rowAt(layout, y) - gesture.startRow : 0;
    const result = dragResult(state.project, sequence, gesture.drag, frames, rows);
    if (result.sequence === sequence) return;
    state.commit(dragLabel(gesture.drag), putSequence(state.project, result.sequence));
    if (gesture.drag.kind === 'move') state.set({ selectedClips: result.ids });
  };

  return {
    overlay,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
        finish(event, false);
      },
      onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => {
        finish(event, true);
      },
    },
  };
}
