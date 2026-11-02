import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

import { notify } from '@/stores/notifications';
import { draggedPaths } from '@/system/fs/dragData';
import { basename } from '@/system/fs/paths';
import { typeOfName } from '@/system/fs/types';

import { readPicture, readPictureBlob, type PictureFile } from '../../shared/editor/readPicture';

import { insertPicture } from './insertPicture';

/** The image files among what's been pasted or dropped. */
export function imageFiles(data: DataTransfer | null): File[] {
  return Array.from(data?.files ?? []).filter((file) => file.type.startsWith('image/'));
}

/** Whether a dragged file's name says it's a picture. */
export const isPicturePath = (path: string): boolean =>
  typeOfName(basename(path)).category === 'image';

async function insertAll(
  view: EditorView,
  pictures: readonly (() => Promise<PictureFile>)[],
  at: number | null,
): Promise<void> {
  if (at !== null && !view.isDestroyed) {
    const { state } = view;
    const inside = Math.min(at, state.doc.content.size);
    view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(inside))));
  }
  for (const read of pictures) {
    try {
      const picture = await read();
      if (view.isDestroyed) return;
      insertPicture(picture)(view.state, view.dispatch);
    } catch {
      notify({
        appId: 'writer',
        title: 'Writer can’t insert this picture',
        body: 'The file couldn’t be read as a picture.',
      });
    }
  }
  if (!view.isDestroyed) view.focus();
}

/** A picture copied from elsewhere; when there's also text or a page, that's what was meant. */
export function handlePicturePaste(view: EditorView, event: ClipboardEvent): boolean {
  const data = event.clipboardData;
  const files = imageFiles(data);
  if (!files.length || data?.getData('text/html') || data?.getData('text/plain')) return false;
  void insertAll(
    view,
    files.map((file) => () => readPictureBlob(file)),
    null,
  );
  return true;
}

/**
 * Pictures dropped on the page, from the Files app or the machine. Other
 * files the OS is dragging are swallowed: their paths aren't text to insert.
 */
export function handlePictureDrop(view: EditorView, event: DragEvent): boolean {
  const data = event.dataTransfer;
  const paths = (data && draggedPaths(data)) ?? [];
  const files = imageFiles(data);
  if (!paths.length && !files.length) return false;
  const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? null;
  const pictures = [
    ...paths.filter(isPicturePath).map((path) => () => readPicture(path)),
    ...files.map((file) => () => readPictureBlob(file)),
  ];
  if (pictures.length) void insertAll(view, pictures, at);
  return true;
}
