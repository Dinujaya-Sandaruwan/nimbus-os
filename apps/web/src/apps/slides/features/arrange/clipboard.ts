/** Cut, copy and paste with the system clipboard, on whichever part of the window has the keys. */
import type { ClipboardEvent } from 'react';

import {
  clipboardText,
  copySelected,
  copySlides,
  cutSelected,
  deleteSlides,
  pasteElements,
  pasteSlides,
  pasteTextAsBox,
  type Store,
} from '../../shared/store/ops';

/** What a window does with a picture that's pasted or dropped: Insert knows how to read one. */
export type InsertPictureFile = (file: File) => void;

const inField = (event: ClipboardEvent) =>
  !!(event.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]');

export function onCopy(store: Store, event: ClipboardEvent): void {
  if (inField(event)) return;
  const state = store.getState();
  if (state.region === 'panel') {
    copySlides(store);
    event.clipboardData.setData('text/plain', '​');
    event.preventDefault();
    return;
  }
  const text = copySelected(store);
  if (text === null) return;
  event.clipboardData.setData('text/plain', text);
  event.preventDefault();
}

export function onCut(store: Store, event: ClipboardEvent): void {
  if (inField(event)) return;
  const state = store.getState();
  if (state.region === 'panel') {
    copySlides(store);
    deleteSlides(store);
    event.clipboardData.setData('text/plain', '​');
    event.preventDefault();
    return;
  }
  const text = cutSelected(store);
  if (text === null) return;
  event.clipboardData.setData('text/plain', text);
  event.preventDefault();
}

/** Text from elsewhere becomes a text box, a picture a picture, and our own copy its shapes. */
export function onPaste(
  store: Store,
  event: ClipboardEvent,
  insertPicture: InsertPictureFile,
): void {
  if (inField(event)) return;
  const state = store.getState();
  if (state.region === 'panel' && pasteSlides(store)) {
    event.preventDefault();
    return;
  }
  const image = [...event.clipboardData.files].find((file) => file.type.startsWith('image/'));
  const text = event.clipboardData.getData('text/plain');
  const ours = clipboardText();
  event.preventDefault();
  if (image && (!text || text !== ours)) insertPicture(image);
  else if (text && text !== ours && text !== '​') pasteTextAsBox(store, text);
  else if (!pasteElements(store)) pasteSlides(store);
}

/** Ribbon Paste, which has no paste event to read: ours first, then what the browser allows. */
export async function pasteFromRibbon(store: Store): Promise<void> {
  const state = store.getState();
  if (state.region === 'panel' && pasteSlides(store)) return;
  let text = '';
  try {
    text = await navigator.clipboard.readText();
  } catch {
    // The browser said no: what we copied ourselves still pastes.
  }
  const ours = clipboardText();
  if (text && text !== ours && text !== '​') pasteTextAsBox(store, text);
  else if (!pasteElements(store)) pasteSlides(store);
}

/** Puts the stamp or text of a ribbon copy on the system clipboard as well. */
export function writeSystemClipboard(text: string | null): void {
  if (text === null) return;
  void navigator.clipboard.writeText(text).catch(() => undefined);
}
