/**
 * The Edit menu: undo, the clipboard, Clear, Fill and Stroke, and Free
 * Transform with its fixed rotations and flips.
 */
import { copyPixels, pasteClip, type Clip } from '../engine/clipboard';
import { canRedo, canUndo } from '../engine/history';
import { createPixels, fillPixels } from '../engine/pixels';
import { flipQuad, rotateQuad } from '../engine/quad';
import { decodeImage, encodeImage } from '../io/codec';
import { activeLayer, type Studio } from '../state/store';
import { beginTransform, transformBy } from '../tools/transform';
import { notify, type ToolApi } from '../tools/types';
import { applyToTarget } from './pixels';
import type { StudioMenu } from './shortcuts';

/** Shared by every Studio window, so pixels can be pasted between documents. */
let studioClip: Clip | null = null;

export function setStudioClip(clip: Clip | null): void {
  studioClip = clip;
}

/** The async clipboard, where the browser (on a secure page) has one. */
const systemClipboard = (): Partial<Clipboard> | undefined =>
  (navigator as { clipboard?: Partial<Clipboard> }).clipboard;

/** Puts the pixels on the system clipboard too, for other apps. */
async function writeSystem(clip: Clip): Promise<void> {
  const board = systemClipboard();
  if (typeof ClipboardItem === 'undefined' || !board?.write) return;
  try {
    const bytes = await encodeImage(clip.pixels, 'image/png');
    const blob = new Blob([bytes as BlobPart], { type: 'image/png' });
    await board.write([new ClipboardItem({ 'image/png': blob })]);
  } catch {
    // The Studio clipboard still has it.
  }
}

/** An image on the system clipboard, if it can be read. */
async function readSystem(): Promise<Uint8Array | null> {
  const board = systemClipboard();
  if (!board?.read) return null;
  try {
    for (const item of await board.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (!type) continue;
      const blob = await item.getType(type);
      return new Uint8Array(await blob.arrayBuffer());
    }
  } catch {
    // Permission refused or nothing readable.
  }
  return null;
}

export function copy(api: ToolApi, merged: boolean): Clip | null {
  const state = api.store.getState();
  const layer = activeLayer(state);
  if (!merged && (!layer || layer.kind === 'adjustment')) {
    notify(api, 'Select a layer with pixels to copy.');
    return null;
  }
  const clip = copyPixels(state.doc, merged ? null : layer);
  if (!clip) {
    notify(api, 'The selected area is empty.');
    return null;
  }
  studioClip = clip;
  void writeSystem(clip);
  return clip;
}

/** Clears the selected pixels: transparent, or the background colour where transparency is locked. */
export function clear(api: ToolApi, label = 'Clear'): void {
  const { background } = api.store.getState();
  applyToTarget(api, label, (p, target) =>
    target.isMask || target.preserveAlpha
      ? fillPixels(createPixels(p.width, p.height), background.r, background.g, background.b)
      : createPixels(p.width, p.height),
  );
}

export function cut(api: ToolApi): void {
  const layer = activeLayer(api.store.getState());
  if (layer?.kind !== 'pixel') {
    notify(api, 'Pick a pixel layer to cut from.');
    return;
  }
  if (copy(api, false)) clear(api, 'Cut');
}

/**
 * Pastes the Studio clipboard, or an image copied in another app. The
 * system clipboard wins when it holds a picture of a different size.
 */
export async function paste(api: ToolApi, inPlace: boolean): Promise<void> {
  let clip = studioClip;
  const bytes = await readSystem();
  if (bytes) {
    try {
      const pixels = await decodeImage(bytes, 'image/png');
      if (clip?.pixels.width !== pixels.width || clip.pixels.height !== pixels.height) {
        const { doc } = api.store.getState();
        clip = {
          pixels,
          x: Math.round((doc.width - pixels.width) / 2),
          y: Math.round((doc.height - pixels.height) / 2),
        };
      }
    } catch {
      // Not a picture this browser can read; fall back to the Studio clipboard.
    }
  }
  if (!clip) {
    notify(api, 'There’s nothing to paste.');
    return;
  }
  const state = api.store.getState();
  state.commit(inPlace ? 'Paste in Place' : 'Paste', pasteClip(state.doc, clip, inPlace));
}

export function editMenu(api: ToolApi, state: Studio): StudioMenu {
  const { history, doc } = state;
  const undoLabel = history.entries[history.index]?.label;
  const redoLabel = history.entries[history.index + 1]?.label;
  const layer = activeLayer(state);
  // Keys like Backspace belong to the tool while it's in the middle of something.
  const busy = state.interaction !== null;
  const turn = (label: string, degrees: number) => () =>
    transformBy(api, label, (q) => rotateQuad(q, degrees));
  const flip = (label: string, horizontal: boolean) => () =>
    transformBy(api, label, (q) => flipQuad(q, horizontal));
  return {
    label: 'Edit',
    replace: true,
    entries: [
      {
        label: canUndo(history) ? `Undo ${undoLabel ?? ''}`.trim() : 'Undo',
        keys: ['Ctrl+Z'],
        disabled: !canUndo(history),
        onSelect: () => state.undo(),
      },
      {
        label: canRedo(history) ? `Redo ${redoLabel ?? ''}`.trim() : 'Redo',
        keys: ['Ctrl+Shift+Z', 'Ctrl+Y'],
        disabled: !canRedo(history),
        onSelect: () => state.redo(),
      },
      { type: 'separator' },
      {
        label: 'Cut',
        keys: ['Ctrl+X'],
        disabled: busy || layer?.kind !== 'pixel',
        onSelect: () => cut(api),
      },
      {
        label: 'Copy',
        keys: ['Ctrl+C'],
        disabled: busy || !layer,
        onSelect: () => void copy(api, false),
      },
      {
        label: 'Copy Merged',
        keys: ['Ctrl+Shift+C'],
        disabled: busy,
        onSelect: () => void copy(api, true),
      },
      { label: 'Paste', keys: ['Ctrl+V'], disabled: busy, onSelect: () => void paste(api, false) },
      {
        label: 'Paste in Place',
        keys: ['Ctrl+Shift+V'],
        disabled: busy,
        onSelect: () => void paste(api, true),
      },
      {
        label: 'Clear',
        keys: ['Delete', 'Backspace'],
        disabled: busy || !layer,
        onSelect: () => clear(api),
      },
      { type: 'separator' },
      {
        label: 'Fill…',
        keys: ['Shift+F5'],
        disabled: !layer,
        onSelect: () => state.set({ dialog: { kind: 'fill' } }),
      },
      {
        label: 'Stroke…',
        disabled: !layer || !doc.selection,
        onSelect: () => state.set({ dialog: { kind: 'stroke' } }),
      },
      { type: 'separator' },
      {
        label: 'Free Transform',
        keys: ['Ctrl+T'],
        disabled: !layer || state.interaction?.kind === 'transform',
        onSelect: () => void beginTransform(api),
      },
      {
        label: 'Transform',
        disabled: !layer,
        submenu: [
          { label: 'Scale', onSelect: () => void beginTransform(api) },
          { label: 'Rotate', onSelect: () => void beginTransform(api) },
          { type: 'separator' },
          { label: 'Rotate 180°', onSelect: turn('Rotate 180°', 180) },
          { label: 'Rotate 90° Clockwise', onSelect: turn('Rotate 90° Clockwise', 90) },
          {
            label: 'Rotate 90° Counter Clockwise',
            onSelect: turn('Rotate 90° Counter Clockwise', -90),
          },
          { type: 'separator' },
          { label: 'Flip Horizontal', onSelect: flip('Flip Horizontal', true) },
          { label: 'Flip Vertical', onSelect: flip('Flip Vertical', false) },
        ],
      },
    ],
  };
}
