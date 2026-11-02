import { NodeSelection, type Command, type EditorState } from 'prosemirror-state';
import type { Node as PMNode } from 'prosemirror-model';

import type { PictureAttrs, PictureCrop, PictureWrap } from '../../shared/model/picture';
import { schema } from '../../shared/model/schema';

/** The smallest a picture can be sized to, a tenth of an inch. */
export const MIN_SIZE = 7.2;
/** The largest, Word's 22 inches. */
export const MAX_SIZE = 22 * 72;

export const WRAPS: readonly { wrap: PictureWrap; label: string }[] = [
  { wrap: 'inline', label: 'In Line with Text' },
  { wrap: 'square', label: 'Square' },
  { wrap: 'tight', label: 'Tight' },
  { wrap: 'topBottom', label: 'Top and Bottom' },
  { wrap: 'behind', label: 'Behind Text' },
  { wrap: 'front', label: 'In Front of Text' },
];

const round = (value: number) => Math.round(value * 100) / 100;

/** The picture that's selected, if one is. */
export function pictureAt(state: EditorState): { node: PMNode; pos: number } | null {
  const { selection } = state;
  return selection instanceof NodeSelection && selection.node.type === schema.nodes.image
    ? { node: selection.node, pos: selection.from }
    : null;
}

/** Changes the picture at `pos`, leaving it selected. */
export function setPictureAt(pos: number, patch: Partial<PictureAttrs>): Command {
  return (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (node?.type !== schema.nodes.image) return false;
    if (dispatch) {
      const tr = state.tr.setNodeMarkup(pos, null, { ...node.attrs, ...patch });
      dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
    }
    return true;
  };
}

/** Changes the selected picture. */
export function setPicture(patch: Partial<PictureAttrs>): Command {
  return (state, dispatch) => {
    const found = pictureAt(state);
    return found ? setPictureAt(found.pos, patch)(state, dispatch) : false;
  };
}

/** Sets how the text wraps; back in line, the picture's offset no longer means anything. */
export function setPictureWrap(wrap: PictureWrap): Command {
  return setPicture(wrap === 'inline' ? { wrap, x: 0, y: 0 } : { wrap });
}

/** Sets one side of the selected picture; the other follows, keeping its proportions. */
export function setPictureSide(side: 'width' | 'height', points: number): Command {
  return (state, dispatch) => {
    const found = pictureAt(state);
    if (!found) return false;
    const { width, height } = found.node.attrs as PictureAttrs;
    const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, points));
    if (width === null || height === null) return setPicture({ [side]: size })(state, dispatch);
    const scale = size / (side === 'width' ? width : height);
    return setPicture({ width: round(width * scale), height: round(height * scale) })(
      state,
      dispatch,
    );
  };
}

/** Turns the selected picture by a quarter or so, keeping within a full turn. */
export function rotatePicture(degrees: number): Command {
  return (state, dispatch) => {
    const found = pictureAt(state);
    if (!found) return false;
    const rotation = (((found.node.attrs.rotation as number) + degrees) % 360 + 360) % 360;
    return setPicture({ rotation })(state, dispatch);
  };
}

/**
 * Crops the selected picture to `crop`. What it shows stays at the same
 * scale, as with Word's crop handles: the frame shrinks with what's cut.
 */
export function cropPicture(crop: PictureCrop | null): Command {
  return (state, dispatch) => {
    const found = pictureAt(state);
    if (!found) return false;
    const { width, height, crop: was } = found.node.attrs as PictureAttrs;
    if (width === null || height === null) return false;
    const across = (c: PictureCrop | null) => 1 - (c?.left ?? 0) - (c?.right ?? 0);
    const down = (c: PictureCrop | null) => 1 - (c?.top ?? 0) - (c?.bottom ?? 0);
    const none = crop && !crop.top && !crop.right && !crop.bottom && !crop.left;
    return setPicture({
      crop: none ? null : crop,
      width: round((width / across(was)) * across(crop)),
      height: round((height / down(was)) * down(crop)),
    })(state, dispatch);
  };
}

/** A picture's width given its other edits taken back: no crop, no turn, no border. */
export function resetPicture(natural: { width: number; height: number } | null): Command {
  return setPicture({
    crop: null,
    rotation: 0,
    border: null,
    ...(natural ?? {}),
  });
}

/** A picture's size once handle `dir` is dragged `dx`, `dy` points. Corners keep its proportions. */
export function resizedPicture(
  size: { width: number; height: number },
  dir: string,
  dx: number,
  dy: number,
  free = false,
): { width: number; height: number } {
  const clamp = (value: number) => round(Math.min(MAX_SIZE, Math.max(MIN_SIZE, value)));
  const across = dir.includes('e') ? dx : dir.includes('w') ? -dx : 0;
  const down = dir.includes('s') ? dy : dir.includes('n') ? -dy : 0;
  const corner = dir.length === 2;
  if (corner && !free) {
    // Whichever way the pointer has gone furthest, relative to the picture's shape, wins.
    const scale = Math.max(
      MIN_SIZE / Math.min(size.width, size.height),
      Math.max((size.width + across) / size.width, (size.height + down) / size.height),
    );
    return { width: clamp(size.width * scale), height: clamp(size.height * scale) };
  }
  return { width: clamp(size.width + across), height: clamp(size.height + down) };
}
