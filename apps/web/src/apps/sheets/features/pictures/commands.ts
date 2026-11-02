import {
  anchorPoint,
  columnLeft,
  rectAnchor,
  rowTop,
  type PixelRect,
} from '../../shared/model/anchor';
import { nextPictureId, type SheetPicture } from '../../shared/model/pictures';
import { sheetById } from '../../shared/model/workbook';
import { refuseUnless } from '../../shared/store/guard';
import { activeSheetOf, type SheetsState, type SheetsStore } from '../../shared/store/store';
import { sheetOf, type Tx } from '../../shared/store/tx';

/** Pictures on a window's sheets: putting one in, moving and deleting it, as undoable steps. */

/** What a picture file gives: its bytes, in a format a workbook may hold, and its size. */
export interface PictureFile {
  name: string;
  mime: string;
  data: Uint8Array;
  width: number;
  height: number;
}

/** The largest a new picture lands, so a photo doesn't bury the sheet. */
const LARGEST = { width: 640, height: 480 };

/** A picture's size on landing: its own, scaled down to fit. */
export function fitted(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, LARGEST.width / width, LARGEST.height / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function setPictures(tx: Tx, sheetId: number, pictures: SheetPicture[]): void {
  const sheet = () => sheetOf(tx.workbook, sheetId);
  refuseUnless(sheet(), 'objects');
  const before = sheet().pictures;
  const put = (value: SheetPicture[] | undefined) => {
    sheet().pictures = value?.length ? value : undefined;
  };
  put(pictures);
  tx.record({ undo: () => put(before), redo: () => put(pictures) });
}

/** Puts a picture on the sheet showing, with its corner at the active cell, and picks it. */
export function placePicture(store: SheetsStore, file: PictureFile): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { row, col } = state.selection.active;
  const id = nextPictureId(sheet.pictures);
  const rect = {
    x: columnLeft(sheet, col),
    y: rowTop(sheet, row),
    ...fitted(file.width, file.height),
  };
  const picture: SheetPicture = {
    id,
    name: file.name,
    mime: file.mime,
    data: file.data,
    // Excel's way with pictures: they move with the cells and keep their size.
    anchor: rectAnchor(sheet, rect, 'oneCell'),
  };
  state.transact('Insert Picture', (tx) => {
    setPictures(tx, sheet.id, [...(sheet.pictures ?? []), picture]);
  });
  selectPicture(store, id);
}

/** The picture picked on the sheet showing, if there is one. */
export function selectedPicture(
  state: Pick<SheetsState, 'engine' | 'activeSheet' | 'drawing'>,
): SheetPicture | undefined {
  const { drawing } = state;
  if (drawing?.sheetId !== state.activeSheet) return undefined;
  const sheet = sheetById(state.engine.workbook, drawing.sheetId);
  return sheet?.pictures?.find((picture) => picture.id === drawing.id);
}

export function selectPicture(store: SheetsStore, id: number): void {
  const { activeSheet } = store.getState();
  store.getState().set({ drawing: { sheetId: activeSheet, id, part: null } });
}

/** Lets go of the picture picked, handing the keyboard back to the cells. */
export function deselectPicture(store: SheetsStore): void {
  store.getState().set({ drawing: null });
  store.getState().focus();
}

function changePicture(
  store: SheetsStore,
  id: number,
  label: string,
  change: (picture: SheetPicture) => SheetPicture,
): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const pictures = (sheet.pictures ?? []).map((each) => (each.id === id ? change(each) : each));
  state.transact(label, (tx) => setPictures(tx, sheet.id, pictures));
}

/** Moves or sizes a picture to a box in sheet pixels, keeping how it follows its cells. */
export function movePicture(store: SheetsStore, id: number, rect: PixelRect): void {
  const sheet = activeSheetOf(store.getState());
  changePicture(store, id, 'Move Picture', (picture) => ({
    ...picture,
    anchor: rectAnchor(sheet, rect, picture.anchor.editAs),
  }));
}

/** Moves a picture a few pixels, as the arrow keys do. */
export function nudgePicture(store: SheetsStore, id: number, dx: number, dy: number): void {
  const sheet = activeSheetOf(store.getState());
  const picture = sheet.pictures?.find((each) => each.id === id);
  if (!picture) return;
  const from = anchorPoint(sheet, picture.anchor.from);
  const to = anchorPoint(sheet, picture.anchor.to);
  movePicture(store, id, {
    x: Math.max(0, from.x + dx),
    y: Math.max(0, from.y + dy),
    width: to.x - from.x,
    height: to.y - from.y,
  });
}

/** Back to the size of the picture's own pixels, its top-left corner where it is. */
export function resetPictureSize(
  store: SheetsStore,
  id: number,
  width: number,
  height: number,
): void {
  const sheet = activeSheetOf(store.getState());
  const picture = sheet.pictures?.find((each) => each.id === id);
  if (!picture) return;
  const { x, y } = anchorPoint(sheet, picture.anchor.from);
  movePicture(store, id, { x, y, width, height });
}

export function deletePicture(store: SheetsStore, id: number): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  state.transact('Delete Picture', (tx) => {
    setPictures(
      tx,
      sheet.id,
      (sheet.pictures ?? []).filter((picture) => picture.id !== id),
    );
  });
  deselectPicture(store);
}
