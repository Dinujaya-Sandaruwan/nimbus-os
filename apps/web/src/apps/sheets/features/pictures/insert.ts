import { useEffect, type RefObject } from 'react';

import { notify } from '@/stores/notifications';

import { Protected } from '../../shared/store/guard';
import type { SheetsStore } from '../../shared/store/store';
import { placePicture, type PictureFile } from './commands';
import { readPictureBlob } from './readPicture';

/** Reads a picture and puts it on the sheet, saying so when the file won't do. */
export async function insertPictureFrom(
  store: SheetsStore,
  read: () => Promise<PictureFile>,
): Promise<void> {
  let file: PictureFile;
  try {
    file = await read();
  } catch {
    notify({
      appId: 'sheets',
      title: 'Sheets can’t insert this picture',
      body: 'The file couldn’t be read as a picture.',
    });
    return;
  }
  try {
    placePicture(store, file);
  } catch (error) {
    // A protected sheet has already said why.
    if (!(error instanceof Protected)) throw error;
  }
}

/** A picture on the clipboard, such as a screenshot, pastes onto the sheet as one. */
export function usePicturePaste(store: SheetsStore, cellsRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const state = store.getState();
      if (!cellsRef.current?.contains(document.activeElement) || state.edit || state.dialog) return;
      const data = event.clipboardData;
      // Something copied from a sheet or a page may carry a picture of itself too: its text wins.
      if (data?.getData('text/plain') !== '') return;
      const file = Array.from(data.files).find((each) => each.type.startsWith('image/'));
      if (!file) return;
      event.preventDefault();
      void insertPictureFrom(store, () => readPictureBlob(file, file.name || 'Picture'));
    };
    // In the capture phase, ahead of the grid's own paste, which sees it was handled.
    document.addEventListener('paste', onPaste, true);
    return () => document.removeEventListener('paste', onPaste, true);
  }, [store, cellsRef]);
}
