import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { WorkbookFormats } from './formats';

const files = new Map<string, Uint8Array>();

vi.mock('@/system/fs', () => ({
  fs: {
    home: () => '/home/u',
    stat: (path: string) =>
      Promise.resolve(files.has(path) ? { size: files.get(path)?.length ?? 0 } : null),
    read: (path: string) => Promise.resolve(files.get(path) ?? new Uint8Array()),
  },
}));

const { createWorkbook } = await import('../../shared/model/workbook');
const { describeProblem, loadWorkbook, openedAs } = await import('./load');
const { useRecentFiles } = await import('./recent');

class Damaged extends Error {}

const formats: WorkbookFormats = {
  readXlsx: (bytes) =>
    bytes[0] === 0
      ? Promise.reject(new Damaged('The sheet XML is not well formed.'))
      : Promise.resolve({ workbook: createWorkbook(), recalculate: true }),
  readText: vi.fn(() => ({ workbook: createWorkbook(), recalculate: false })),
  writeXlsx: () => new Uint8Array(),
  writeText: () => '',
  isDamaged: (error) => error instanceof Damaged,
};

const text = (s: string) => new TextEncoder().encode(s);

beforeEach(() => {
  files.clear();
  useRecentFiles.setState({ files: [] });
  vi.mocked(formats.readText).mockClear();
});

describe('loadWorkbook', () => {
  it('reads a workbook, says whether to recalculate, and puts it on the Recent list', async () => {
    files.set('/home/u/Sales.xlsx', new Uint8Array([80, 75]));
    const opened = await loadWorkbook('/home/u/Sales.xlsx', formats);
    expect(opened.recalculate).toBe(true);
    expect(useRecentFiles.getState().files.map((file) => file.path)).toEqual([
      '/home/u/Sales.xlsx',
    ]);
  });

  it('reads comma and tab separated files as text, by name', async () => {
    files.set('/home/u/list.tsv', text('a\tb'));
    await loadWorkbook('/home/u/list.tsv', formats);
    expect(formats.readText).toHaveBeenCalledWith('a\tb', 'list.tsv');
  });

  it("says Excel's words for damaged, missing and foreign files", async () => {
    files.set('/home/u/Bad.xlsx', new Uint8Array([0]));
    files.set('/home/u/notes.docx', text('x'));
    const problem = async (path: string) =>
      describeProblem(await loadWorkbook(path, formats).catch((e: unknown) => e), path);
    expect(await problem('/home/u/Bad.xlsx')).toEqual({
      title: 'We found a problem with some content in ‘Bad.xlsx’.',
      message: 'The sheet XML is not well formed. Sheets couldn’t recover it.',
    });
    expect((await problem('/home/u/Gone.xlsx')).title).toBe('Sorry, we couldn’t find ‘Gone.xlsx’.');
    expect((await problem('/home/u/notes.docx')).title).toBe(
      'Sheets cannot open the file ‘notes.docx’.',
    );
    expect(useRecentFiles.getState().files).toEqual([]);
  });

  it('opens a template as a new workbook, leaving it off the Recent list', async () => {
    files.set('/home/u/Budget.xltx', new Uint8Array([80, 75]));
    await loadWorkbook('/home/u/Budget.xltx', formats);
    expect(useRecentFiles.getState().files).toEqual([]);
    expect(openedAs('/home/u/Budget.xltx')).toEqual({ path: null, name: 'Budget1' });
    expect(openedAs('/home/u/Sales.xlsx')).toEqual({
      path: '/home/u/Sales.xlsx',
      name: 'Sales.xlsx',
    });
  });
});
