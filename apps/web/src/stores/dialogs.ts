/**
 * Alerts and confirmations. Apps await a result instead of wiring up their
 * own modal; the dialog layer shows one at a time, as a sheet on the window
 * it belongs to or centred on screen.
 */
import { create } from 'zustand';

export interface DialogButton<T> {
  label: string;
  value: T;
  /** `default` answers Enter, `cancel` answers Escape. */
  role?: 'default' | 'cancel' | 'destructive';
}

export interface DialogOptions<T> {
  title: string;
  message?: string;
  buttons: DialogButton<T>[];
  /** Show as a sheet on this window. */
  windowId?: string;
  /** App whose icon is shown; defaults to the window's app. */
  appId?: string;
}

interface OpenDialog extends DialogOptions<unknown> {
  id: number;
  resolve: (value: unknown) => void;
}

export const useDialogStore = create<{ queue: OpenDialog[] }>()(() => ({ queue: [] }));

let nextId = 1;

export function showDialog<T>(options: DialogOptions<T>): Promise<T> {
  return new Promise<T>((resolve) => {
    const dialog: OpenDialog = {
      ...(options as DialogOptions<unknown>),
      id: nextId++,
      resolve: resolve as (value: unknown) => void,
    };
    useDialogStore.setState((s) => ({ queue: [...s.queue, dialog] }));
  });
}

export function answerDialog(id: number, value: unknown): void {
  const dialog = useDialogStore.getState().queue.find((d) => d.id === id);
  if (!dialog) return;
  useDialogStore.setState((s) => ({ queue: s.queue.filter((d) => d.id !== id) }));
  dialog.resolve(value);
}

/** Closes a window's dialogs with their cancel answer, e.g. when it closes. */
export function dismissDialogsFor(windowId: string): void {
  for (const dialog of useDialogStore.getState().queue) {
    if (dialog.windowId !== windowId) continue;
    const cancel = dialog.buttons.find((b) => b.role === 'cancel') ?? dialog.buttons.at(-1);
    answerDialog(dialog.id, cancel?.value);
  }
}

export function confirm(options: {
  title: string;
  message?: string;
  confirmLabel?: string;
  destructive?: boolean;
  windowId?: string;
  appId?: string;
}): Promise<boolean> {
  return showDialog<boolean>({
    title: options.title,
    message: options.message,
    windowId: options.windowId,
    appId: options.appId,
    buttons: [
      { label: 'Cancel', value: false, role: 'cancel' },
      {
        label: options.confirmLabel ?? 'OK',
        value: true,
        role: options.destructive ? 'destructive' : 'default',
      },
    ],
  });
}
