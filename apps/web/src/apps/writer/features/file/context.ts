import { createContext, useContext, type KeyboardEvent } from 'react';

import { openFile } from './open';
import { saveFile, saveFileAs, type FileContext } from './save';

/** The window's document and file format, for File's commands wherever they're given. */
export const FileContextValue = createContext<FileContext | null>(null);

export function useFileContext(): FileContext {
  const ctx = useContext(FileContextValue);
  if (!ctx) throw new Error('useFileContext() must be used inside a Writer window');
  return ctx;
}

/**
 * Word's keys for File, wherever the focus is in the window: Ctrl+O
 * opens, Ctrl+S saves, F12 is Save As and Ctrl+P goes to Print.
 */
export function fileKeyDown(ctx: FileContext, event: KeyboardEvent): void {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (mod && !event.altKey && !event.shiftKey && key === 'o') {
    event.preventDefault();
    void openFile(ctx);
  } else if (mod && !event.altKey && !event.shiftKey && key === 's') {
    event.preventDefault();
    void saveFile(ctx);
  } else if (mod && !event.altKey && !event.shiftKey && key === 'p') {
    // Not the browser's own printing, which would print the whole desktop.
    event.preventDefault();
    ctx.store.getState().set({ backstage: 'print' });
  } else if (event.key === 'F12' && !mod && !event.altKey && !event.shiftKey) {
    event.preventDefault();
    void saveFileAs(ctx);
  }
}
