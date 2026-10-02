import { createContext, useContext, type KeyboardEvent } from 'react';

import { openFile } from './open';
import { saveFile, saveFileAs, type FileContext } from './save';

/** The window's workbook and file formats, for File's commands wherever they're given. */
export const FileContextValue = createContext<FileContext | null>(null);

export function useFileContext(): FileContext {
  const ctx = useContext(FileContextValue);
  if (!ctx) throw new Error('useFileContext() must be used inside a Sheets window');
  return ctx;
}

/**
 * Excel's keys for File, wherever the focus is in the window: Ctrl+O
 * opens, Ctrl+S saves, F12 is Save As and Ctrl+P goes to Print. Returns whether the key
 * was File's.
 */
export function fileKeyDown(ctx: FileContext, event: KeyboardEvent): boolean {
  const mod = event.ctrlKey || event.metaKey;
  const plain = !event.altKey && !event.shiftKey;
  const key = event.key.toLowerCase();
  if (mod && plain && key === 'o') void openFile(ctx);
  else if (mod && plain && key === 's') void saveFile(ctx);
  else if (event.key === 'F12' && !mod && plain) void saveFileAs(ctx);
  // Not the browser's own printing, which would print the whole desktop.
  else if (mod && plain && key === 'p') ctx.store.getState().set({ backstage: 'print' });
  else return false;
  event.preventDefault();
  return true;
}
