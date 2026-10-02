import { notify } from '@/stores/notifications';

import type { SheetsStore } from '../../shared/store/store';

import {
  clipboardState,
  copySelection,
  liveClip,
  pasteClip,
  pasteData,
  type ClipboardData,
} from './clip';
import type { PasteOptions } from './paste';

/**
 * The system clipboard, so what Sheets copies pastes in other apps and
 * the other way round. Keyboard copy and paste go through the browser's
 * clipboard events (clipboardGrid.ts); the ribbon's buttons come here.
 */

/**
 * Cuts or copies the selection from the ribbon: through the browser's
 * copy command, which the grid's own handler answers with text and a
 * table, else straight to the Clipboard API.
 */
export function cutOrCopy(store: SheetsStore, command: 'cut' | 'copy'): void {
  store.getState().focus();
  const before = clipboardState.getState().clip;
  try {
    // execCommand is deprecated but remains the only way to fill the clipboard's text and HTML at once.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    document.execCommand(command);
  } catch {
    // Not allowed here; done below instead.
  }
  if (clipboardState.getState().clip !== before) return;
  const clip = copySelection(store, command === 'cut');
  if (!clip || typeof navigator === 'undefined' || !('clipboard' in navigator)) return;
  const write =
    typeof ClipboardItem === 'undefined'
      ? navigator.clipboard.writeText(clip.text)
      : navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([clip.text], { type: 'text/plain' }),
            'text/html': new Blob([clip.html], { type: 'text/html' }),
          }),
        ]);
  write.catch(() => undefined);
}

/** What the system clipboard holds; null when the browser won't say. */
export async function readClipboard(): Promise<ClipboardData | null> {
  if (typeof navigator === 'undefined' || !('clipboard' in navigator)) return null;
  try {
    const data: ClipboardData = {};
    for (const item of await navigator.clipboard.read()) {
      if (item.types.includes('text/html'))
        data.html = await (await item.getType('text/html')).text();
      if (item.types.includes('text/plain'))
        data.text = await (await item.getType('text/plain')).text();
    }
    return data;
  } catch {
    // Some browsers read only text.
    return navigator.clipboard.readText().then(
      (text) => ({ text }),
      () => null,
    );
  }
}

/**
 * Pastes from the ribbon: what's marching in Sheets, else what the system
 * clipboard holds, read with the browser's leave. Resolves once pasted.
 */
export async function ribbonPaste(store: SheetsStore, options: PasteOptions = {}): Promise<void> {
  const clip = liveClip();
  if (clip) {
    pasteClip(store, clip, options);
    store.getState().focus();
    return;
  }
  const data = await readClipboard();
  if (data) pasteData(store, data, options);
  else
    notify({
      appId: 'sheets',
      title: 'Sheets can’t reach the clipboard',
      body: 'The browser keeps it from the page. Use Ctrl+V to paste.',
    });
  store.getState().focus();
}
