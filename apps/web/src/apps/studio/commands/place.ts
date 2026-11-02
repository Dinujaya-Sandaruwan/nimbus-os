/**
 * Bringing a picture into the open document as a new layer: File › Place
 * Image, or dropping a file on the canvas.
 */
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { draggedPaths } from '@/system/fs/dragData';
import { basename, dirname } from '@/system/fs/paths';

import { renderDocument } from '../engine/composite';
import { createPixelLayer, insertAbove, type Doc } from '../engine/document';
import type { Pixels } from '../engine/pixels';
import { resizePixels } from '../engine/transform';
import { readDocument } from '../io/files';
import { isDirty } from '../state/store';
import { whileBusy } from './busy';
import { alertFailure, loadFile, openable, picturesFolder, type CommandContext } from './file';

const stem = (name: string): string => name.replace(/\.[^./]+$/, '') || name;

/** The document with `pixels` on a new layer, centred and shrunk to fit if they're bigger. */
export function withPlaced(doc: Doc, pixels: Pixels, name: string): Doc {
  const fit = Math.min(1, doc.width / pixels.width, doc.height / pixels.height);
  const placed =
    fit < 1 ? resizePixels(pixels, pixels.width * fit, pixels.height * fit, 'bicubic') : pixels;
  const layer = createPixelLayer(
    name,
    placed,
    Math.round((doc.width - placed.width) / 2),
    Math.round((doc.height - placed.height) / 2),
  );
  return { ...doc, layers: insertAbove(doc.layers, layer, doc.activeId), activeId: layer.id };
}

async function place(ctx: CommandContext, name: string, read: () => Promise<Doc>): Promise<void> {
  try {
    await whileBusy(ctx.store, `Placing ${name}…`, async () => {
      const picture = await read();
      const state = ctx.store.getState();
      state.commit('Place Image', withPlaced(state.doc, renderDocument(picture), stem(name)));
    });
  } catch (error) {
    await alertFailure(ctx, `“${name}” couldn’t be placed.`, error);
  }
}

export async function placeFile(ctx: CommandContext, path: string): Promise<void> {
  await place(ctx, basename(path), () => loadFile(path));
}

export async function placeImage(ctx: CommandContext): Promise<void> {
  const { path } = ctx.store.getState();
  const target = await showOpenDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : picturesFolder(),
    accept: openable,
    title: 'Place Image',
  });
  if (target) await placeFile(ctx, target);
}

/** One picture from a drop, with its path when it came from the OS's own file system. */
interface Dropped {
  path: string | null;
  name: string;
  read: () => Promise<Doc>;
}

/** Whether a drag holds something that could be dropped on the canvas. */
export const dragHasFiles = (data: DataTransfer): boolean =>
  data.types.includes('application/x-nimbus-paths') || data.types.includes('Files');

/**
 * Handles a drop: the first picture opens in a window that has nothing in
 * it yet, and anything else becomes a new layer. Runs one file at a time.
 */
export async function dropOnCanvas(ctx: CommandContext, data: DataTransfer): Promise<void> {
  const paths = draggedPaths(data);
  // The browser empties the transfer once the event ends: take what's needed now.
  const files = paths ? [] : [...data.files];
  const items: Dropped[] = paths
    ? await pictures(paths)
    : files.map((file) => ({
        path: null,
        name: file.name,
        read: async () =>
          readDocument(new Uint8Array(await file.arrayBuffer()), file.type, file.name),
      }));
  if (!items.length) {
    ctx.store.getState().setStatus('Only pictures can be dropped here.');
    return;
  }
  for (const { name, read, path } of items) {
    const state = ctx.store.getState();
    const untouched = !state.path && !isDirty(state) && state.history.index === 0;
    if (untouched && path) {
      try {
        await whileBusy(ctx.store, `Opening ${name}…`, async () => {
          ctx.store.getState().load(await read(), path, name);
        });
      } catch (error) {
        await alertFailure(ctx, `“${name}” couldn’t be opened.`, error);
      }
    } else {
      await place(ctx, name, read);
    }
  }
}

async function pictures(paths: string[]) {
  const entries = await Promise.all(paths.map((path) => fs.stat(path).catch(() => null)));
  return paths.flatMap((path, i) => {
    const entry = entries[i];
    if (!entry || entry.type === 'directory' || !openable(entry)) return [];
    return [{ name: basename(path), path, read: () => loadFile(path) }];
  });
}
