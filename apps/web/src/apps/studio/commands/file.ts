/**
 * New, Open, Save, Save As, Export, Revert: moving documents in and out of
 * files.
 */
import { showDialog } from '@/stores/dialogs';
import { showOpenDialog, showSaveDialog } from '@/stores/file-dialogs';
import { useSessionStore } from '@/stores/session';
import { fs, type FileEntry } from '@/system/fs';
import { canWrite } from '@/system/fs/access';
import { basename, dirname, join } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';
import { launchApp } from '@/system/launch';

import type { RGB } from '../engine/color';
import { createDocument, detachBuffers, type Doc } from '../engine/document';
import { MAX_SIDE } from '../io/codec';
import {
  encodeExport,
  exportPixels,
  formatFor,
  openNotice,
  readDocument,
  SAVE_FORMATS,
  withExtension,
  writeDocument,
  type ExportOptions,
  type SaveFormat,
} from '../io/files';
import { unwrittenInPsd, writePsd } from '../io/psd';
import { isDirty, type StudioStore } from '../state/store';
import { whileBusy } from './busy';
import { rememberFile } from './recents';

export interface CommandContext {
  store: StudioStore;
  windowId: string;
}

/** Files Studio can open. */
export const openable = (entry: FileEntry): boolean =>
  entry.type === 'directory' ||
  typeOfEntry(entry).category === 'image' ||
  /\.(ora|psd)$/i.test(entry.name);

const MAX_BYTES = 256 * 1024 * 1024;

export function picturesFolder(): string {
  const user = useSessionStore.getState().user;
  return join(user === 'root' ? '/root' : `/home/${user}`, 'Pictures');
}

export async function alertFailure(
  ctx: CommandContext,
  title: string,
  error: unknown,
): Promise<void> {
  await showDialog({
    title,
    message: error instanceof Error ? error.message : String(error),
    windowId: ctx.windowId,
    buttons: [{ label: 'OK', value: null, role: 'default' }],
  });
}

/** Reads a file into a document. */
export async function loadFile(path: string) {
  const entry = await fs.stat(path);
  if (!entry) throw new Error('The file no longer exists.');
  if (entry.size > MAX_BYTES) throw new Error('This file is too large to open.');
  const bytes = await fs.read(path);
  const doc = await readDocument(bytes, typeOfEntry(entry).mime, entry.name);
  rememberFile(path);
  return doc;
}

export async function openFile(ctx: CommandContext): Promise<void> {
  const { path } = ctx.store.getState();
  const target = await showOpenDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : picturesFolder(),
    accept: openable,
    title: 'Open',
  });
  if (!target) return;
  const state = ctx.store.getState();
  // An untouched untitled window takes the file; otherwise open another window.
  if (!state.path && !isDirty(state) && state.history.index === 0) {
    await reload(ctx, target, 'opened', `Opening ${basename(target)}…`);
  } else {
    launchApp('studio', { path: target });
  }
}

/** Loads `target` into this window, under the spinner. */
async function reload(
  ctx: CommandContext,
  target: string,
  verb: string,
  label: string,
): Promise<void> {
  try {
    await whileBusy(ctx.store, label, async () => {
      const doc = await loadFile(target);
      const state = ctx.store.getState();
      state.load(doc, target, basename(target));
      state.setStatus(openNotice(doc));
    });
  } catch (error) {
    await alertFailure(ctx, `“${basename(target)}” couldn’t be ${verb}.`, error);
  }
}

async function write(ctx: CommandContext, target: string): Promise<boolean> {
  const saved = await whileBusy(ctx.store, `Saving ${basename(target)}…`, () =>
    writeNow(ctx, target),
  );
  return saved ?? false;
}

async function writeNow(ctx: CommandContext, target: string): Promise<boolean> {
  const format = formatFor(target) ?? SAVE_FORMATS[0];
  if (!format) return false;
  const { doc, setStatus } = ctx.store.getState();
  try {
    const bytes = await writeDocument(doc, format);
    await fs.write(target, bytes);
    rememberFile(target);
    // Whatever changed while writing still counts as unsaved.
    const state = ctx.store.getState();
    if (state.doc === doc) state.markSaved(target, basename(target));
    else state.set({ path: target, name: basename(target) });
    const flattened = !format.layered && doc.layers.length > 1;
    setStatus(flattened ? `Saved a flattened ${format.label} copy.` : `Saved ${basename(target)}.`);
    return true;
  } catch (error) {
    setStatus(null);
    await alertFailure(ctx, `“${basename(target)}” couldn’t be saved.`, error);
    return false;
  }
}

export async function saveFileAs(ctx: CommandContext): Promise<boolean> {
  const { path, name, doc } = ctx.store.getState();
  // Layered work defaults to a format that keeps the layers.
  const current = path ? formatFor(path) : null;
  const layered = doc.layers.length > 1 || doc.layers.some((l) => l.kind !== 'pixel');
  const format = current && (current.layered || !layered) ? current : (SAVE_FORMATS[0] ?? current);
  const target = await showSaveDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : picturesFolder(),
    defaultName: format ? withExtension(name, format) : name,
    title: 'Save As',
  });
  if (!target) return false;
  if (/\.psd$/i.test(target)) return writePsdCopy(ctx, target);
  const withFormat = formatFor(target) ? target : `${target}.${format?.extension ?? 'ora'}`;
  return write(ctx, withFormat);
}

/**
 * Writes a Photoshop copy. The document stays as it is, since type and shapes
 * would come back as plain pixels: its own file keeps them editable.
 */
async function writePsdCopy(ctx: CommandContext, target: string): Promise<boolean> {
  const { doc, setStatus } = ctx.store.getState();
  const done = await whileBusy(ctx.store, `Exporting ${basename(target)}…`, async () => {
    try {
      await fs.write(target, writePsd(detachBuffers(doc)));
      const lost = unwrittenInPsd(doc);
      setStatus(
        lost
          ? `Exported ${basename(target)}. Adjustment layers only show in its merged picture.`
          : `Exported ${basename(target)}.`,
      );
      return true;
    } catch (error) {
      setStatus(null);
      await alertFailure(ctx, `“${basename(target)}” couldn’t be exported.`, error);
      return false;
    }
  });
  return done ?? false;
}

/** File › Export Photoshop Copy. */
export async function exportPsd(ctx: CommandContext): Promise<boolean> {
  const { path, name } = ctx.store.getState();
  const chosen = await showSaveDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : picturesFolder(),
    defaultName: `${name.replace(/\.[^./]+$/, '') || 'Untitled'}.psd`,
    title: 'Export Photoshop Copy',
  });
  if (!chosen) return false;
  return writePsdCopy(ctx, /\.psd$/i.test(chosen) ? chosen : `${chosen}.psd`);
}

export async function saveFile(ctx: CommandContext): Promise<boolean> {
  const { path } = ctx.store.getState();
  if (!path || !formatFor(path)) return saveFileAs(ctx);
  const entry = await fs.stat(path).catch(() => null);
  if (entry && !canWrite(entry, useSessionStore.getState())) return saveFileAs(ctx);
  return write(ctx, path);
}

/** Writes a flattened copy in `format`, leaving the document as it is. */
export async function exportFile(
  ctx: CommandContext,
  format: SaveFormat,
  options: ExportOptions,
): Promise<boolean> {
  const { path, name, doc, setStatus } = ctx.store.getState();
  const chosen = await showSaveDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : picturesFolder(),
    defaultName: withExtension(name, format),
    title: 'Export As',
  });
  if (!chosen) return false;
  // The export's format wins over whatever extension was typed.
  const typed = formatFor(chosen);
  const target =
    typed === format
      ? chosen
      : typed
        ? chosen.replace(/\.[^./]+$/, `.${format.extension}`)
        : `${chosen}.${format.extension}`;
  const label = `Exporting ${basename(target)}…`;
  const done = await whileBusy(ctx.store, label, async () => {
    try {
      const bytes = await encodeExport(exportPixels(doc, format, options), format, options.quality);
      await fs.write(target, bytes);
      setStatus(`Exported ${basename(target)}.`);
      return true;
    } catch (error) {
      setStatus(null);
      await alertFailure(ctx, `“${basename(target)}” couldn’t be exported.`, error);
      return false;
    }
  });
  return done ?? false;
}

export async function revertFile(ctx: CommandContext): Promise<void> {
  const { path } = ctx.store.getState();
  if (!path) return;
  await reload(ctx, path, 'reopened', `Reopening ${basename(path)}…`);
}

/** What File › New makes. */
export interface NewDocumentSpec {
  name: string;
  width: number;
  height: number;
  resolution: number;
  /** Null for a transparent first layer. */
  background: RGB | null;
}

export const createFromSpec = (spec: NewDocumentSpec): Doc =>
  createDocument(spec.width, spec.height, {
    background: spec.background,
    resolution: spec.resolution,
  });

const side = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_SIDE
    ? value
    : null;

const channel = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 255;

/** Reads a spec passed to a new window, which could hold anything. */
export function readNewDocumentSpec(value: unknown): NewDocumentSpec | null {
  if (!value || typeof value !== 'object') return null;
  const spec = value as Record<string, unknown>;
  const width = side(spec.width);
  const height = side(spec.height);
  if (!width || !height) return null;
  const bg = spec.background as Record<string, unknown> | null | undefined;
  const background =
    bg && channel(bg.r) && channel(bg.g) && channel(bg.b) ? { r: bg.r, g: bg.g, b: bg.b } : null;
  const resolution =
    typeof spec.resolution === 'number' && spec.resolution > 0 ? spec.resolution : 72;
  const name = typeof spec.name === 'string' && spec.name.trim() ? spec.name.trim() : 'Untitled';
  return { name, width, height, resolution, background };
}

/** Starts a document here if this window is untouched, else in a new one. */
export function newDocument(ctx: CommandContext, spec: NewDocumentSpec): void {
  const state = ctx.store.getState();
  if (!state.path && !isDirty(state) && state.history.index === 0) {
    state.load(createFromSpec(spec), null, spec.name);
  } else {
    launchApp('studio', { newDocument: spec });
  }
}

/** Asks about unsaved changes; true when it's fine to go on. */
export async function confirmDiscard(ctx: CommandContext): Promise<boolean> {
  const state = ctx.store.getState();
  if (!isDirty(state)) return true;
  const choice = await showDialog({
    title: `Do you want to save the changes you made to “${state.name}”?`,
    message: 'Your changes will be lost if you don’t save them.',
    windowId: ctx.windowId,
    buttons: [
      { label: 'Don’t Save', value: 'discard' },
      { label: 'Cancel', value: 'cancel', role: 'cancel' },
      { label: 'Save', value: 'save', role: 'default' },
    ],
  });
  if (choice === 'cancel') return false;
  if (choice === 'save') return saveFile(ctx);
  return true;
}
