import { createContext, useContext, type KeyboardEvent } from 'react';

import { openFile } from './open';
import { saveFile, saveFileAs, type FileContext } from './save';

export const FileContextValue = createContext<FileContext | null>(null);

export function useFileContext(): FileContext {
  const ctx = useContext(FileContextValue);
  if (!ctx) throw new Error('useFileContext() must be used inside a Slides window');
  return ctx;
}

/** Ctrl+O, Ctrl+S, F12 and Ctrl+P, wherever the focus is. Returns whether the key was File's. */
export function fileKeyDown(ctx: FileContext, event: KeyboardEvent): boolean {
  const mod = event.ctrlKey || event.metaKey;
  const plain = !event.altKey && !event.shiftKey;
  const key = event.key.toLowerCase();
  if (mod && plain && key === 'o') void openFile(ctx);
  else if (mod && plain && key === 's') void saveFile(ctx);
  else if (event.key === 'F12' && !mod && plain) void saveFileAs(ctx);
  else if (mod && plain && key === 'p') ctx.store.getState().set({ backstage: 'print' });
  else return false;
  event.preventDefault();
  return true;
}
