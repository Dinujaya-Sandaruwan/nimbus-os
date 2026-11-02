/**
 * What dragging clips does, as pure functions: the timeline shows the
 * result live while the pointer moves and commits it on release.
 */
import type { PlaceMode } from '../../shared/edit/place';
import { moveClips } from '../../shared/edit/move';
import {
  rateStretch,
  rippleTrim,
  rollEdit,
  slideClips,
  slipClips,
  trimClips,
  type Edge,
} from '../../shared/edit/trim';
import { clipEnd, findClip } from '../../shared/model/lookup';
import type { Id, Project, Sequence, TrackKind } from '../../shared/model/types';
import type { ToolId } from '../../shared/store/tools';

export type TrimTool = 'trim' | 'ripple' | 'roll' | 'stretch';

export type ClipDrag =
  | { kind: 'move'; ids: readonly Id[]; grabbed: TrackKind; mode: PlaceMode; copy: boolean }
  | { kind: 'trim'; tool: TrimTool; ids: readonly Id[]; edge: Edge }
  | { kind: 'slip'; ids: readonly Id[] }
  | { kind: 'slide'; ids: readonly Id[] };

/**
 * What dragging the middle of a clip does with each tool. Only the Selection
 * tool moves it: the edit tools work on its edges, and missing one by a few
 * pixels mustn't drag the clip over its neighbours.
 */
export function bodyDrag(tool: ToolId, ids: readonly Id[], grabbed: TrackKind): ClipDrag | null {
  if (tool === 'slip') return { kind: 'slip', ids };
  if (tool === 'slide') return { kind: 'slide', ids };
  if (tool === 'selection') return { kind: 'move', ids, grabbed, mode: 'overwrite', copy: false };
  return null;
}

/** The History name each drag commits under. */
export function dragLabel(drag: ClipDrag): string {
  switch (drag.kind) {
    case 'move':
      if (drag.copy) return 'Duplicate';
      return drag.mode === 'insert' ? 'Insert Move' : 'Move';
    case 'trim':
      return {
        trim: 'Trim',
        ripple: 'Ripple Trim',
        roll: 'Rolling Edit',
        stretch: 'Rate Stretch',
      }[drag.tool];
    case 'slip':
      return 'Slip';
    case 'slide':
      return 'Slide';
  }
}

/** The frames of the drag's edges, which snap to other edges as they move. */
export function dragEdges(sequence: Sequence, drag: ClipDrag): number[] {
  const clips = drag.ids.flatMap((id) => {
    const ref = findClip(sequence, id);
    return ref ? [ref.clip] : [];
  });
  switch (drag.kind) {
    case 'move':
    case 'slide':
      return clips.flatMap((c) => [c.start, clipEnd(c)]);
    case 'trim':
      return clips.map((c) => (drag.edge === 'start' ? c.start : clipEnd(c)));
    case 'slip':
      return [];
  }
}

export interface DragResult {
  sequence: Sequence;
  /** How far the drag went, after limits. */
  frames: number;
  /** The clips selected afterwards: copies get new ids. */
  ids: Id[];
}

/**
 * The sequence after dragging `frames` along and `rows` down (negative
 * is up) from where the drag started.
 */
export function dragResult(
  project: Project,
  sequence: Sequence,
  drag: ClipDrag,
  frames: number,
  rows: number,
): DragResult {
  switch (drag.kind) {
    case 'move': {
      // Linked video and audio part vertically, as in Premiere: dragging
      // video up takes its audio down, away from the middle.
      const away = drag.grabbed === 'video' ? -rows : rows;
      const move = { frames, videoTracks: away, audioTracks: away };
      const result = moveClips(sequence, drag.ids, move, drag.mode, drag.copy);
      return { sequence: result.sequence, frames: result.move.frames, ids: result.ids };
    }
    case 'trim': {
      const run = {
        trim: trimClips,
        ripple: rippleTrim,
        roll: rollEdit,
        stretch: (_: Project, ...rest: Parameters<typeof rateStretch>) => rateStretch(...rest),
      }[drag.tool];
      const result = run(project, sequence, drag.ids, drag.edge, frames);
      return { ...result, ids: [...drag.ids] };
    }
    case 'slip': {
      // Dragging right shows earlier source, as if pulling the film along.
      const result = slipClips(project, sequence, drag.ids, -frames);
      return { ...result, ids: [...drag.ids] };
    }
    case 'slide':
      return { ...slideClips(project, sequence, drag.ids, frames), ids: [...drag.ids] };
  }
}
