import { NodeSelection, type Command, type EditorState } from 'prosemirror-state';

import { roomAt } from '../../shared/editor/room';
import { schema } from '../../shared/model/schema';
import { PX_PER_PT } from '../../shared/model/units';

/** A picture ready to go in: its data and its natural size in pixels. */
export interface Picture {
  src: string;
  width: number;
  height: number;
}

/**
 * The size a picture goes in at, in points: its natural size at 96 dpi,
 * scaled down with its proportions kept when it's wider than the room.
 */
export function pictureSize(
  picture: Pick<Picture, 'width' | 'height'>,
  room: number | null,
): { width: number; height: number } {
  const scale = room && picture.width > room ? room / picture.width : 1;
  const points = (px: number) => Math.round(((px * scale) / PX_PER_PT) * 100) / 100;
  return { width: points(picture.width), height: points(picture.height) };
}

/** Whether a picture can go in at the cursor: somewhere text can. */
export function canInsertPicture(state: EditorState): boolean {
  const { $from } = state.selection;
  return $from.parent.inlineContent || state.selection instanceof NodeSelection;
}

/** Word's name for the next picture: Picture 1, Picture 2 and on. */
function nextName(state: EditorState): string {
  let count = 0;
  state.doc.descendants((node) => {
    if (node.type === schema.nodes.image) count++;
  });
  return `Picture ${count + 1}`;
}

/**
 * Insert ▸ Pictures: the picture goes in line with the text in place of
 * the selection, fitted to the page or cell, and is left selected.
 */
export function insertPicture(picture: Picture): Command {
  return (state, dispatch) => {
    if (!canInsertPicture(state)) return false;
    if (!dispatch) return true;
    const image = schema.nodes.image.create({
      src: picture.src,
      name: nextName(state),
      ...pictureSize(picture, roomAt(state)),
    });
    const tr = state.tr.replaceSelectionWith(image, false);
    const { $from } = tr.selection;
    if ($from.nodeBefore?.eq(image))
      tr.setSelection(NodeSelection.create(tr.doc, $from.pos - image.nodeSize));
    dispatch(tr.scrollIntoView());
    return true;
  };
}
