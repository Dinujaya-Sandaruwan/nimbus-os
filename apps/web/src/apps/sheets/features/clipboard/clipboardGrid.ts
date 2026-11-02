import { useEffect, type KeyboardEvent, type RefObject } from 'react';

import type { SheetsStore } from '../../shared/store/store';

import { clearClip, copySelection, liveClip, pasteClip, pasteData } from './clip';

/** Opened by Ctrl+Alt+V and the Paste menu. */
export const PASTE_SPECIAL = 'pasteSpecial';

/**
 * Copy, cut and paste on the grid through the browser's clipboard events,
 * which carry the system clipboard both ways: Ctrl+C, Ctrl+X and Ctrl+V
 * (and the browser's own Edit menu) while the cells have the keyboard and
 * no cell is being typed in.
 */
export function useClipboardEvents(
  store: SheetsStore,
  cellsRef: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    const ours = () => {
      return (
        cellsRef.current?.contains(document.activeElement) === true &&
        !store.getState().edit &&
        !store.getState().dialog
      );
    };
    const onCopy = (event: ClipboardEvent) => {
      if (!ours() || event.defaultPrevented) return;
      event.preventDefault();
      const clip = copySelection(store, event.type === 'cut');
      if (!clip || !event.clipboardData) return;
      event.clipboardData.setData('text/plain', clip.text);
      event.clipboardData.setData('text/html', clip.html);
    };
    const onPaste = (event: ClipboardEvent) => {
      if (!ours() || event.defaultPrevented) return;
      event.preventDefault();
      const read = (type: string) => {
        const value = event.clipboardData?.getData(type) ?? '';
        return value === '' ? undefined : value;
      };
      pasteData(store, { text: read('text/plain'), html: read('text/html') });
    };
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('paste', onPaste);
    };
  }, [store, cellsRef]);
}

/**
 * The clipboard's keys on the grid in Ready mode: Esc ends copy mode,
 * Enter pastes what's marching and ends it, and Ctrl+Alt+V opens Paste
 * Special. Returns whether it handled the key.
 */
export function clipboardKeyDown(store: SheetsStore, event: KeyboardEvent): boolean {
  const state = store.getState();
  if (state.edit) return false;
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.altKey && !event.shiftKey && event.code === 'KeyV') {
    if (liveClip()?.cut === false) state.openDialog(PASTE_SPECIAL);
    return true;
  }
  if (mod || event.altKey || event.shiftKey) return false;
  const clip = liveClip();
  if (!clip) return false;
  if (event.key === 'Escape') {
    clearClip();
    return true;
  }
  if (event.key === 'Enter') {
    if (pasteClip(store, clip)) clearClip();
    return true;
  }
  return false;
}
