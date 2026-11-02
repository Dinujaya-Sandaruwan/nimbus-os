import { createStore, useStore } from 'zustand';

import type { RangeRef } from '../../shared/model/address';
import { showAlert } from '../../shared/store/alert';
import { clearAll } from '../../shared/store/clearing';
import { activeRangeOf, isSingleCell, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import {
  applyPaste,
  MERGED_CELL,
  pasteArea,
  splitsMerge,
  type ClipboardExtension,
  type PasteArea,
  type PasteOptions,
} from './paste';
import { copyRanges, MULTIPLE_SELECTIONS, transposeSnapshot, type Snapshot } from './snapshot';
import { clipIdOf, htmlSnapshot, snapshotHtml, snapshotText, textSnapshot } from './text';

/**
 * What was last copied or cut, shared by every Sheets window as Excel's
 * clipboard is: the cells, the window and range they came from (which
 * march while copy mode lasts), and the text forms put on the system
 * clipboard for other apps.
 */
export interface Clip {
  id: string;
  snapshot: Snapshot;
  cut: boolean;
  store: SheetsStore;
  sheetId: number;
  ranges: RangeRef[];
  /** The window's version when copied: any other change ends copy mode, as in Excel. */
  version: number;
  text: string;
  html: string;
}

/** The clip, as state the marching ants follow. */
export const clipboardState = createStore<{ clip: Clip | null }>(() => ({ clip: null }));

/** The clip while `store` shows it marching, or null. */
export function useCopyMode(store: SheetsStore): Clip | null {
  const clip = useStore(clipboardState, (state) => state.clip);
  const version = useStore(store, (state) => state.version);
  return clip?.store === store && clip.version === version ? clip : null;
}

/** The clip while copy mode lasts: nothing changed in its window since it was copied. */
export function liveClip(): Clip | null {
  const { clip } = clipboardState.getState();
  return clip && clip.store.getState().version === clip.version ? clip : null;
}

/** Ends copy mode, as Esc does. */
export function clearClip(): void {
  if (clipboardState.getState().clip) clipboardState.setState({ clip: null });
}

let extensions: readonly ClipboardExtension[] = [];

/** Has what a feature keeps on cells (notes, validation...) copied and pasted with them. */
export function registerClipboardExtension(extension: ClipboardExtension): () => void {
  extensions = [...extensions.filter((other) => other.id !== extension.id), extension];
  return () => {
    extensions = extensions.filter((other) => other !== extension);
  };
}

let clips = 0;

/**
 * Copies (or cuts) the selection, as Ctrl+C and Ctrl+X do: keeps the
 * cells for pasting and marks them marching. Returns the clip, whose text
 * and HTML go on the system clipboard, or null after telling the user why
 * it couldn't.
 */
export function copySelection(store: SheetsStore, cut = false): Clip | null {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const book = state.engine.workbook;
  const { ranges } = state.selection;
  if (cut && ranges.length > 1) {
    showAlert(store, MULTIPLE_SELECTIONS);
    return null;
  }
  const snapshot = copyRanges(book, sheet, ranges);
  if (typeof snapshot === 'string') {
    showAlert(store, snapshot);
    return null;
  }
  const [range] = ranges;
  if (ranges.length === 1 && range)
    for (const extension of extensions) {
      const data = extension.copy(book, sheet.id, range);
      if (data !== undefined) snapshot.extras[extension.id] = data;
    }
  const id = `${String(Date.now())}-${String(++clips)}`;
  const dateSystem = book.date1904 ? 1904 : 1900;
  const clip: Clip = {
    id,
    snapshot,
    cut,
    store,
    sheetId: sheet.id,
    ranges: ranges.map((each) => ({ ...each })),
    version: state.version,
    text: snapshotText(snapshot, dateSystem),
    html: snapshotHtml(snapshot, id, dateSystem),
  };
  clipboardState.setState({ clip });
  return clip;
}

/** Where a paste of `snapshot` lands on the selection, or Excel's refusal. */
function pasteAreas(
  store: SheetsStore,
  snapshot: Snapshot,
  cut: boolean,
): { sheetId: number; areas: PasteArea[] } | string {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { selection } = state;
  let targets: { range: RangeRef; single: boolean }[];
  if (selection.ranges.length > 1) {
    if (cut || snapshot.rows !== 1 || snapshot.cols !== 1) return MULTIPLE_SELECTIONS;
    targets = selection.ranges.map((range) => ({ range, single: false }));
  } else
    targets = [{ range: activeRangeOf(selection), single: isSingleCell(selection, sheet.merges) }];
  const areas: PasteArea[] = [];
  for (const target of targets) {
    const area = pasteArea(snapshot, target.range, { cut, single: target.single });
    if (typeof area === 'string') return area;
    if (splitsMerge(sheet, area.range)) return MERGED_CELL;
    areas.push(area);
  }
  return { sheetId: sheet.id, areas };
}

/** What the last paste in a window was, so Paste Options can paste it again another way. */
export interface LastPaste {
  store: SheetsStore;
  snapshot: Snapshot;
  options: PasteOptions;
  area: RangeRef;
  sheetId: number;
  /** The window's version after it: the button goes once anything else changes. */
  version: number;
  /** Whether it came from Sheets (all options apply) or another app (text). */
  fromSheets: boolean;
}

export const lastPasteState = createStore<{ last: LastPaste | null }>(() => ({ last: null }));

/** The paste Paste Options can change, while nothing has changed since. */
export function useLastPaste(store: SheetsStore): LastPaste | null {
  const last = useStore(lastPasteState, (state) => state.last);
  const version = useStore(store, (state) => state.version);
  return last?.store === store && last.version === version ? last : null;
}

/**
 * Pastes `snapshot` on the selection with `options`, as one undoable
 * step, and selects what it pasted. Tells the user, in Excel's words, when
 * it can't. Returns whether it pasted.
 */
export function pasteSnapshot(
  store: SheetsStore,
  snapshot: Snapshot,
  options: PasteOptions = {},
  fromSheets = true,
): boolean {
  const source = options.transpose ? transposeSnapshot(snapshot) : snapshot;
  const found = pasteAreas(store, source, false);
  if (typeof found === 'string') {
    showAlert(store, found);
    return false;
  }
  const { sheetId, areas } = found;
  const state = store.getState();
  state.transact('Paste', (tx) => {
    for (const area of areas) applyPaste(tx, sheetId, source, area, options, extensions);
    selectPasted(store, areas);
  });
  const [first] = areas;
  if (first)
    lastPasteState.setState({
      last: {
        store,
        snapshot,
        options,
        area: first.range,
        sheetId,
        version: store.getState().version,
        fromSheets,
      },
    });
  return true;
}

/**
 * Paints `snapshot`'s formats on the selection for the Format Painter, as
 * one undoable step. Unlike a paste it doesn't offer Paste Options after.
 */
export function pasteFormats(store: SheetsStore, snapshot: Snapshot): boolean {
  const found = pasteAreas(store, snapshot, false);
  if (typeof found === 'string') {
    showAlert(store, found);
    return false;
  }
  const { sheetId, areas } = found;
  store.getState().transact('Format Painter', (tx) => {
    for (const area of areas)
      applyPaste(tx, sheetId, snapshot, area, { what: 'formats' }, extensions);
    selectPasted(store, areas);
  });
  return true;
}

function selectPasted(store: SheetsStore, areas: readonly PasteArea[]): void {
  const [first] = areas;
  if (!first) return;
  if (areas.length > 1) return;
  const { selection } = store.getState();
  const range = first.range;
  const active =
    selection.active.row >= range.top &&
    selection.active.row <= range.bottom &&
    selection.active.col >= range.left &&
    selection.active.col <= range.right
      ? selection.active
      : undefined;
  store.getState().select(rangeSelection(range, active), { reveal: false });
}

/**
 * Pastes the clip on the selection: a copy as `options` say (all by
 * default), keeping copy mode; a cut moves the cells, references to them
 * following, and ends it.
 */
export function pasteClip(store: SheetsStore, clip: Clip, options: PasteOptions = {}): boolean {
  if (!clip.cut) {
    const pasted = pasteSnapshot(store, clip.snapshot, options);
    // Copy mode lasts through pastes, so the next one can paste again.
    if (pasted && clip.store === store && clipboardState.getState().clip === clip)
      clipboardState.setState({ clip: { ...clip, version: store.getState().version } });
    return pasted;
  }
  const found = pasteAreas(store, clip.snapshot, true);
  if (typeof found === 'string') {
    showAlert(store, found);
    return false;
  }
  const [area] = found.areas;
  const [from] = clip.ranges;
  if (!area || !from) return false;
  if (clip.store === store) {
    store.getState().transact('Paste', (tx) => {
      tx.structure((engine) =>
        engine.moveRange(clip.sheetId, from, found.sheetId, area.range.top, area.range.left),
      );
      selectPasted(store, [area]);
    });
  } else {
    // Into another window: pasted there, then cleared here, each undone in its own window.
    store.getState().transact('Paste', (tx) => {
      applyPaste(tx, found.sheetId, clip.snapshot, area, {}, extensions);
      selectPasted(store, [area]);
    });
    clip.store.getState().transact('Cut', (tx) => {
      clearAll(tx, clip.sheetId, [from]);
    });
  }
  clearClip();
  return true;
}

/** What a paste event or the system clipboard carries. */
export interface ClipboardData {
  text?: string;
  html?: string;
}

/**
 * Pastes what the system clipboard holds: Sheets' own copy as itself
 * (formulas, formatting and all), another app's table with its formatting,
 * or text entered as if typed. Our own copy after Esc pastes nothing, as
 * in Excel. Returns whether it pasted.
 */
export function pasteData(
  store: SheetsStore,
  data: ClipboardData,
  options: PasteOptions = {},
): boolean {
  const clip = liveClip();
  const ours = data.html ? clipIdOf(data.html) : null;
  if (clip && (ours === clip.id || (!ours && data.text !== undefined && data.text === clip.text)))
    return pasteClip(store, clip, options);
  if (ours) return false;
  const html = data.html ? htmlSnapshot(data.html) : null;
  if (html) return pasteSnapshot(store, html, options, false);
  const text = data.text ? textSnapshot(data.text) : null;
  if (text) return pasteSnapshot(store, text, { what: 'values', ...options }, false);
  return false;
}

/**
 * Pastes the last paste again another way, as choosing from Paste Options
 * does: undoes it, then pastes the same cells over the same place with
 * `options`. Copy mode carries on if it was on.
 */
export function repaste(store: SheetsStore, last: LastPaste, options: PasteOptions): boolean {
  const clip = liveClip();
  const marching = clip?.store === store && clip.snapshot === last.snapshot ? clip : null;
  store.getState().undo();
  if (store.getState().activeSheet !== last.sheetId) store.getState().setActiveSheet(last.sheetId);
  // Turned the other way, it pastes from the corner at its own size.
  const sameWay = !options.transpose === !last.options.transpose;
  const { top, left } = last.area;
  const corner = { top, left, bottom: top, right: left };
  store.getState().select(rangeSelection(sameWay ? last.area : corner), { reveal: false });
  const pasted = pasteSnapshot(store, last.snapshot, options, last.fromSheets);
  if (pasted && marching && clipboardState.getState().clip === marching)
    clipboardState.setState({ clip: { ...marching, version: store.getState().version } });
  return pasted;
}
