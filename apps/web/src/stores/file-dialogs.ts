/**
 * Open and Save panels shared by all apps. Like alerts, apps await the
 * chosen path (null when cancelled).
 */
import { create } from 'zustand';

import type { FileEntry } from '@/system/fs';

export interface FileDialogOptions {
  mode: 'open' | 'save';
  /** Show as a sheet on this window. */
  windowId?: string;
  title?: string;
  /** Folder to start in; defaults to the last folder used. */
  directory?: string;
  /** Suggested file name when saving. */
  defaultName?: string;
  /** Which files can be opened; folders can always be browsed. */
  accept?: (entry: FileEntry) => boolean;
  /** Label of the confirming button. */
  acceptLabel?: string;
}

export interface OpenFileDialog extends FileDialogOptions {
  id: number;
  resolve: (path: string | null) => void;
}

export const useFileDialogStore = create<{ dialog: OpenFileDialog | null }>()(() => ({
  dialog: null,
}));

let nextId = 1;
let lastDirectory: string | null = null;

export function rememberDirectory(path: string): void {
  lastDirectory = path;
}

export function startDirectory(options: FileDialogOptions, home: string): string {
  return options.directory ?? lastDirectory ?? home;
}

function show(options: FileDialogOptions): Promise<string | null> {
  // Only one panel at a time: a new request cancels the previous one.
  useFileDialogStore.getState().dialog?.resolve(null);
  return new Promise((resolve) => {
    useFileDialogStore.setState({ dialog: { ...options, id: nextId++, resolve } });
  });
}

export function closeFileDialog(id: number, path: string | null): void {
  const dialog = useFileDialogStore.getState().dialog;
  if (dialog?.id !== id) return;
  useFileDialogStore.setState({ dialog: null });
  dialog.resolve(path);
}

export function showOpenDialog(options: Omit<FileDialogOptions, 'mode'> = {}) {
  return show({ ...options, mode: 'open' });
}

export function showSaveDialog(options: Omit<FileDialogOptions, 'mode'> = {}) {
  return show({ ...options, mode: 'save' });
}

/** Cancels the panel shown on a window that is closing. */
export function dismissFileDialogFor(windowId: string): void {
  const dialog = useFileDialogStore.getState().dialog;
  if (dialog?.windowId === windowId) closeFileDialog(dialog.id, null);
}
