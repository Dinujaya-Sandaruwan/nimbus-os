import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { WorkbookFormats } from './formats';

const files = new Map<string, Uint8Array | string>();

vi.mock('@/system/fs', () => ({
  fs: {
    home: () => '/home/u',
    stat: (path: string) =>
      Promise.resolve(files.has(path) ? { size: 1, mode: 0o644, uid: 1000, gid: 1000 } : null),
    write: (path: string, data: Uint8Array | string) => {
      files.set(path, data);
      return Promise.resolve();
    },
  },
}));

const { useDialogStore } = await import('@/stores/dialogs');
const { useFileDialogStore } = await import('@/stores/file-dialogs');
const { createWorkbook } = await import('../../shared/model/workbook');
const { createSheetsStore, isDirty } = await import('../../shared/store/store');
const { fileKeyDown } = await import('./context');
const { fileNotices } = await import('./notices');
const { useSheetsOptions } = await import('../../shared/store/options');
const { useRecentFiles } = await import('./recent');
const { confirmClose, saveFile, saveFileAs, savedProperties } = await import('./save');

const formats: WorkbookFormats = {
  readXlsx: () => Promise.reject(new Error('unused')),
  readText: () => ({ workbook: createWorkbook(), recalculate: false }),
  writeXlsx: (workbook) => new TextEncoder().encode(JSON.stringify(workbook.properties)),
  writeText: (_workbook, sheetId, delimiter) => `sheet ${String(sheetId)}${delimiter}values`,
  isDamaged: () => false,
};

/** Answers the next save panel with `path`. */
function answerPanel(path: string | null) {
  return vi.waitFor(() => {
    const dialog = useFileDialogStore.getState().dialog;
    if (!dialog) throw new Error('no panel yet');
    useFileDialogStore.setState({ dialog: null });
    dialog.resolve(path);
    return dialog;
  });
}

/** Answers the next question with `value`. */
function answerDialog(value: unknown) {
  return vi.waitFor(() => {
    const [dialog] = useDialogStore.getState().queue;
    if (!dialog) throw new Error('no dialog yet');
    useDialogStore.setState({ queue: [] });
    dialog.resolve(value);
    return dialog;
  });
}

function edited(path: string | null = null, name = 'Book1') {
  const store = createSheetsStore(createWorkbook(), { path, name });
  const { activeSheet } = store.getState();
  store.getState().transact('Typing', (tx) => tx.enter(activeSheet, 0, 0, '42'));
  return { store, windowId: 'w', formats };
}

beforeEach(() => {
  files.clear();
  useRecentFiles.setState({ files: [] });
  useSheetsOptions.setState({ userName: '', csvWarning: true });
});

describe('savedProperties', () => {
  it('records who saved the workbook last and when, keeping its author', () => {
    const now = new Date('2026-09-29T08:30:15.250Z');
    expect(savedProperties({ creator: 'Ada', title: 'Q3' }, 'Grace', now)).toEqual({
      creator: 'Ada',
      title: 'Q3',
      created: '2026-09-29T08:30:15Z',
      lastModifiedBy: 'Grace',
      modified: '2026-09-29T08:30:15Z',
    });
  });
});

describe('saving', () => {
  it('asks where to save a new workbook, saves it as .xlsx and signs it', async () => {
    useSheetsOptions.setState({ userName: 'Grace' });
    const ctx = edited();
    const saving = saveFile(ctx);
    const panel = await answerPanel('/home/u/Documents/Budget');
    expect(panel.defaultName).toBe('Book1.xlsx');
    expect(panel.directory).toBe('/home/u/Documents');
    expect(await saving).toBe(true);
    const saved = JSON.parse(
      new TextDecoder().decode(files.get('/home/u/Documents/Budget.xlsx') as Uint8Array),
    ) as Record<string, string>;
    expect(saved.lastModifiedBy).toBe('Grace');
    const state = ctx.store.getState();
    expect(state.name).toBe('Budget.xlsx');
    expect(isDirty(state)).toBe(false);
    expect(useRecentFiles.getState().files[0]?.path).toBe('/home/u/Documents/Budget.xlsx');
  });

  it('saves a CSV file in place, as CSV, and warns that features are lost', async () => {
    files.set('/home/u/list.csv', 'old');
    const ctx = edited('/home/u/list.csv', 'list.csv');
    expect(await saveFile(ctx)).toBe(true);
    expect(files.get('/home/u/list.csv')).toBe(
      `sheet ${String(ctx.store.getState().activeSheet)},values`,
    );
    expect(fileNotices(ctx.store).getState().dataLoss).toBe('csv');
  });

  it("doesn't warn again once told not to", async () => {
    useSheetsOptions.setState({ csvWarning: false });
    const ctx = edited();
    const saving = saveFileAs(ctx, 'tsv');
    expect((await answerPanel('/home/u/list')).defaultName).toBe('Book1.tsv');
    expect(await saving).toBe(true);
    expect(files.has('/home/u/list.tsv')).toBe(true);
    expect(fileNotices(ctx.store).getState().dataLoss).toBe(null);
  });

  it('saves with Ctrl+S and asks where with F12', async () => {
    files.set('/home/u/a.xlsx', 'old');
    const ctx = edited('/home/u/a.xlsx', 'a.xlsx');
    const key = (init: Partial<KeyboardEvent>) =>
      fileKeyDown(ctx, {
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        preventDefault: () => undefined,
        ...init,
      } as never);
    expect(key({ key: 's', ctrlKey: true })).toBe(true);
    await vi.waitFor(() => expect(isDirty(ctx.store.getState())).toBe(false));
    expect(key({ key: 'F12' })).toBe(true);
    await answerPanel(null);
    expect(key({ key: 'x', ctrlKey: true })).toBe(false);
  });
});

describe('closing', () => {
  it('closes a saved workbook without asking', async () => {
    const ctx = { ...edited(), store: createSheetsStore(createWorkbook()) };
    expect(await confirmClose(ctx)).toBe(true);
  });

  it('asks to save changes: Cancel keeps the window, Don’t Save lets it go', async () => {
    const ctx = edited();
    const cancel = confirmClose(ctx);
    const dialog = await answerDialog('cancel');
    expect(dialog.title).toBe('Want to save your changes to ‘Book1’?');
    expect(await cancel).toBe(false);
    const discard = confirmClose(ctx);
    await answerDialog('discard');
    expect(await discard).toBe(true);
  });

  it('saves first when told to', async () => {
    const ctx = edited();
    const closing = confirmClose(ctx);
    await answerDialog('save');
    await answerPanel('/home/u/Book1.xlsx');
    expect(await closing).toBe(true);
    expect(files.has('/home/u/Book1.xlsx')).toBe(true);
  });
});
