import { describe, expect, it } from 'vitest';

import { createWorkbook } from '../../shared/model/workbook';
import { createSheetsStore } from '../../shared/store/store';
import type { Engine } from '../../shared/engine/engine';
import { deletePicture, fitted, movePicture, nudgePicture, placePicture } from './commands';
import { pictureUrl } from './pictureUrl';

const FILE = {
  name: 'logo.png',
  mime: 'image/png',
  data: new Uint8Array([1, 2, 3, 4]),
  width: 200,
  height: 100,
};

const pictures = (store: ReturnType<typeof createSheetsStore>) =>
  store.getState().engine.workbook.sheets[0]?.pictures;

describe('pictures on a sheet', () => {
  it('lands at the active cell at its own size, picked, and undoes', () => {
    const store = createSheetsStore(createWorkbook());
    placePicture(store, FILE);
    const [picture] = pictures(store) ?? [];
    expect(picture?.anchor.editAs).toBe('oneCell');
    expect(picture?.anchor.from).toMatchObject({ row: 0, col: 0 });
    expect(store.getState().drawing?.id).toBe(picture?.id);
    store.getState().undo();
    expect(pictures(store)).toBeUndefined();
    store.getState().redo();
    expect(pictures(store)).toHaveLength(1);
  });

  it('never lands bigger than the view can take, nor changes its proportions', () => {
    expect(fitted(200, 100)).toEqual({ width: 200, height: 100 });
    expect(fitted(4000, 2000)).toEqual({ width: 640, height: 320 });
    expect(fitted(1000, 2000)).toEqual({ width: 240, height: 480 });
  });

  it('moves, nudges and deletes as undoable steps', () => {
    const store = createSheetsStore(createWorkbook());
    placePicture(store, FILE);
    const id = pictures(store)?.[0]?.id ?? 0;
    movePicture(store, id, { x: 300, y: 200, width: 100, height: 50 });
    const moved = pictures(store)?.[0]?.anchor;
    expect(moved?.from.col).toBeGreaterThan(0);
    expect(moved?.editAs).toBe('oneCell');
    nudgePicture(store, id, 1, 0);
    expect(pictures(store)?.[0]?.anchor).not.toEqual(moved);
    deletePicture(store, id);
    expect(pictures(store)).toBeUndefined();
    expect(store.getState().drawing).toBeNull();
    store.getState().undo();
    expect(pictures(store)).toHaveLength(1);
  });

  it('follows rows inserted above, keeping its size', () => {
    const workbook = createWorkbook();
    const store = createSheetsStore(workbook);
    placePicture(store, FILE);
    const sheet = workbook.sheets[0];
    const before = sheet?.pictures?.[0]?.anchor;
    const span = (before?.to.row ?? 0) - (before?.from.row ?? 0);
    store
      .getState()
      .transact('Insert', (tx) =>
        tx.structure((engine: Engine) => engine.insertRows(sheet?.id ?? 0, 0, 3)),
      );
    const after = store.getState().engine.workbook.sheets[0]?.pictures?.[0]?.anchor;
    expect(after?.from.row).toBe(3);
    expect((after?.to.row ?? 0) - (after?.from.row ?? 0)).toBe(span);
    store.getState().undo();
    expect(store.getState().engine.workbook.sheets[0]?.pictures?.[0]?.anchor.from.row).toBe(0);
  });

  it('shows as a data URL', () => {
    expect(pictureUrl(FILE)).toBe('data:image/png;base64,AQIDBA==');
  });
});
