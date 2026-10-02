import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WindowHandle } from '@/shell/window/WindowContext';

const files = new Map<string, Uint8Array>();

vi.mock('@/system/fs', () => ({
  fs: {
    home: () => '/home/u',
    stat: (path: string) =>
      Promise.resolve(files.has(path) ? { size: files.get(path)?.length ?? 0 } : null),
    read: (path: string) => Promise.resolve(files.get(path) ?? new Uint8Array()),
  },
}));

const { WindowContext } = await import('@/shell/window/WindowContext');
const { readCsv } = await import('../features/csv');
const { createSheetsStore } = await import('../shared/store/store');
const { FILE_FORMATS } = await import('./fileFormats');
const { default: SheetsApp } = await import('./SheetsApp');

afterEach(cleanup);
beforeEach(() => files.clear());

const text = (s: string) => new TextEncoder().encode(s);

function open(path: string) {
  const setTitle = vi.fn();
  const window = {
    id: 'w',
    setTitle,
    setCloseGuard: () => () => undefined,
  } as unknown as WindowHandle;
  render(
    <WindowContext.Provider value={window}>
      <SheetsApp windowId="w" args={{ path }} />
    </WindowContext.Provider>,
  );
  return setTitle;
}

describe('opening files', () => {
  it('opens an Excel workbook under its name', { timeout: 15_000 }, async () => {
    const { workbook } = readCsv('Region,Total\nNorth,5', 'Sales.csv');
    files.set('/home/u/Sales.xlsx', FILE_FORMATS.writeXlsx(workbook));
    const setTitle = open('/home/u/Sales.xlsx');
    await vi.waitFor(() => expect(setTitle).toHaveBeenCalledWith('Sales.xlsx'), { timeout: 8000 });
    expect(screen.getByRole('tab', { name: 'Sales' })).toBeTruthy();
  });

  it('works out the formulas of a CSV file, which has no values saved', () => {
    const opened = FILE_FORMATS.readText('go,="ok-"&A1', 'list.csv');
    const store = createSheetsStore(opened.workbook, { recalculate: opened.recalculate });
    const { engine, activeSheet } = store.getState();
    expect(engine.getValue(activeSheet, 0, 1)).toBe('ok-go');
  });

  it("says what's wrong with a damaged workbook, in Excel's words", async () => {
    files.set('/home/u/Broken.xlsx', text('not a zip'));
    open('/home/u/Broken.xlsx');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('We found a problem with some content in ‘Broken.xlsx’.');
  });
});
