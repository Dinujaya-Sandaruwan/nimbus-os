import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/system/fs', () => ({
  fs: { home: () => '/home/u', stat: () => Promise.resolve(null) },
}));
vi.mock('@/system/launch', () => ({ launchApp: vi.fn() }));

const { launchApp } = await import('@/system/launch');
const { createWorkbook } = await import('../../shared/model/workbook');
const { createSheetsStore, SheetsContext } = await import('../../shared/store/store');
const { Backstage } = await import('./Backstage');
const { FileContextValue } = await import('./context');
const { useRecentFiles } = await import('./recent');

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(launchApp).mockClear();
  useRecentFiles.setState({ files: [] });
});

function setup(page = 'home', slots: Parameters<typeof Backstage>[0] = {}) {
  const store = createSheetsStore(createWorkbook());
  store.getState().set({ backstage: page });
  render(
    <SheetsContext.Provider value={store}>
      <FileContextValue.Provider value={{ store, windowId: 'w', formats: {} as never }}>
        <Backstage {...slots} />
      </FileContextValue.Provider>
    </SheetsContext.Provider>,
  );
  return store;
}

describe('Backstage', () => {
  it('opens on Home, with new workbooks and recent files', () => {
    useRecentFiles.setState({
      files: [{ path: '/home/u/Documents/Sales.xlsx', used: Date.now(), pinned: false }],
    });
    setup();
    expect(screen.getByRole('button', { name: 'Blank workbook' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Monthly budget' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Recent workbooks' }).textContent).toContain(
      'Sales.xlsx',
    );
  });

  it('starts an untouched window on a template from New', () => {
    const store = setup('new');
    fireEvent.click(screen.getByRole('button', { name: 'Invoice' }));
    expect(store.getState().name).toBe('Invoice1');
    expect(store.getState().backstage).toBeNull();
  });

  it('opens a blank workbook in a new window', () => {
    setup('new');
    fireEvent.click(screen.getByRole('button', { name: 'Blank workbook' }));
    expect(launchApp).toHaveBeenCalledWith('sheets', undefined);
  });

  it("edits the workbook's properties on Info", () => {
    const store = setup('info');
    const title = screen.getByLabelText('Title');
    fireEvent.change(title, { target: { value: 'Year end' } });
    act(() => {
      fireEvent.blur(title);
    });
    expect(store.getState().engine.workbook.properties.title).toBe('Year end');
  });

  it('offers the file types to save in on Save As', () => {
    setup('saveAs');
    const type = screen.getByLabelText<HTMLSelectElement>('File type');
    expect([...type.options].map((option) => option.value)).toEqual(['xlsx', 'csv', 'tsv']);
  });

  it('shows Print and Export only when the app puts them in', () => {
    setup('home', { print: <p>Preview</p> });
    expect(screen.getByRole('button', { name: 'Print' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Export' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(screen.getByText('Preview')).toBeTruthy();
  });
});
