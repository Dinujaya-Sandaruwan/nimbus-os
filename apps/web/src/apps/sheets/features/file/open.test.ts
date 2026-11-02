import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { WorkbookFormats } from './formats';

const files = new Map<string, Uint8Array>();

vi.mock('@/system/fs', () => ({
  fs: {
    home: () => '/home/u',
    stat: (path: string) => Promise.resolve(files.has(path) ? { size: 1 } : null),
    read: (path: string) => Promise.resolve(files.get(path) ?? new Uint8Array()),
  },
}));
vi.mock('@/system/fs/operations', () => ({
  importFiles: (dropped: File[], dir: string) =>
    Promise.resolve(
      dropped.map((file) => {
        files.set(`${dir}/${file.name}`, new Uint8Array([1]));
        return `${dir}/${file.name}`;
      }),
    ),
}));
vi.mock('@/system/launch', () => ({ launchApp: vi.fn() }));

const { useDialogStore } = await import('@/stores/dialogs');
const { useFileDialogStore } = await import('@/stores/file-dialogs');
const { PATHS_MIME } = await import('@/system/fs/dnd');
const { launchApp } = await import('@/system/launch');
const { addSheet, createWorkbook } = await import('../../shared/model/workbook');
const { createSheetsStore } = await import('../../shared/store/store');
const { dropFiles, newFromTemplate, openFile, openPath } = await import('./open');
const { templateById } = await import('./templates');
const { useRecentFiles } = await import('./recent');

const formats: WorkbookFormats = {
  readXlsx: () => {
    const workbook = createWorkbook();
    addSheet(workbook, 'Data');
    return Promise.resolve({ workbook, recalculate: false });
  },
  readText: () => ({ workbook: createWorkbook(), recalculate: false }),
  writeXlsx: () => new Uint8Array(),
  writeText: () => '',
  isDamaged: () => false,
};

const context = () => ({ store: createSheetsStore(createWorkbook()), windowId: 'w', formats });

function dataTransfer(init: { paths?: string[]; files?: File[] }): DataTransfer {
  return {
    types: init.paths ? [PATHS_MIME] : ['Files'],
    getData: (type: string) =>
      type === PATHS_MIME && init.paths ? JSON.stringify(init.paths) : '',
    files: init.files ?? [],
  } as unknown as DataTransfer;
}

beforeEach(() => {
  files.clear();
  useRecentFiles.setState({ files: [] });
  vi.mocked(launchApp).mockClear();
});

describe('opening', () => {
  it('opens in an untouched new window, replacing Book1', async () => {
    files.set('/home/u/Sales.xlsx', new Uint8Array([1]));
    const ctx = context();
    expect(await openPath(ctx, '/home/u/Sales.xlsx')).toBe(true);
    const state = ctx.store.getState();
    expect(state.name).toBe('Sales.xlsx');
    expect(state.engine.workbook.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1', 'Data']);
    expect(launchApp).not.toHaveBeenCalled();
  });

  it('opens in a window of its own when this one holds work', async () => {
    const ctx = context();
    const { activeSheet } = ctx.store.getState();
    ctx.store.getState().transact('Typing', (tx) => tx.enter(activeSheet, 0, 0, '1'));
    await openPath(ctx, '/home/u/Sales.xlsx');
    expect(launchApp).toHaveBeenCalledWith('sheets', { path: '/home/u/Sales.xlsx' });
  });

  it('asks which workbook to open with File › Open', async () => {
    files.set('/home/u/Documents/a.csv', new Uint8Array([1]));
    const ctx = context();
    const opening = openFile(ctx);
    const panel = await vi.waitFor(() => {
      const dialog = useFileDialogStore.getState().dialog;
      if (!dialog) throw new Error('no panel yet');
      return dialog;
    });
    expect(panel.directory).toBe('/home/u/Documents');
    expect(panel.accept?.({ name: 'x.docx', type: 'file' } as never)).toBe(false);
    useFileDialogStore.setState({ dialog: null });
    panel.resolve('/home/u/Documents/a.csv');
    expect(await opening).toBe(true);
    expect(ctx.store.getState().name).toBe('a.csv');
  });

  it('says why a missing file can’t be opened', async () => {
    const opening = openPath(context(), '/home/u/Gone.xlsx');
    const dialog = await vi.waitFor(() => {
      const [first] = useDialogStore.getState().queue;
      if (!first) throw new Error('no dialog yet');
      return first;
    });
    expect(dialog.title).toBe('Sorry, we couldn’t find ‘Gone.xlsx’.');
    useDialogStore.setState({ queue: [] });
    dialog.resolve(null);
    expect(await opening).toBe(false);
  });
});

describe('dropping', () => {
  it('opens dropped workbooks, leaving other files alone', async () => {
    files.set('/home/u/a.xlsx', new Uint8Array([1]));
    const ctx = context();
    expect(dropFiles(ctx, dataTransfer({ paths: ['/home/u/a.xlsx', '/home/u/b.png'] }))).toBe(true);
    await vi.waitFor(() => expect(ctx.store.getState().name).toBe('a.xlsx'));
  });

  it('copies files dropped from the computer into Documents and opens them', async () => {
    const ctx = context();
    const file = new File(['x'], 'Report.xlsx');
    expect(dropFiles(ctx, dataTransfer({ files: [file] }))).toBe(true);
    await vi.waitFor(() => expect(ctx.store.getState().path).toBe('/home/u/Documents/Report.xlsx'));
  });
});

describe('templates', () => {
  it('starts an untouched window on a template, its formulas worked out', () => {
    const ctx = context();
    newFromTemplate(ctx, templateById('budget')!);
    const state = ctx.store.getState();
    expect(state.name).toBe('Monthly budget1');
    expect(state.path).toBeNull();
    expect(state.engine.getValue(state.activeSheet, 7, 2)).toBe(4950);
  });

  it('opens a template in a window of its own when this one holds work', () => {
    const ctx = context();
    const { activeSheet } = ctx.store.getState();
    ctx.store.getState().transact('Typing', (tx) => tx.enter(activeSheet, 0, 0, '1'));
    newFromTemplate(ctx, templateById('invoice')!);
    expect(launchApp).toHaveBeenCalledWith('sheets', { template: 'invoice' });
  });
});
