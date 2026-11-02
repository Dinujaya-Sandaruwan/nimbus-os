import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createWorkbook } from '../../shared/model/workbook';
import { createSheetsStore, SheetsContext } from '../../shared/store/store';

import { FileContextValue } from './context';
import { DataLossBar } from './DataLossBar';
import { fileNotices } from './notices';
import { useSheetsOptions } from '../../shared/store/options';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore(createWorkbook());
  const formats = {} as never;
  render(
    <SheetsContext.Provider value={store}>
      <FileContextValue.Provider value={{ store, windowId: 'w', formats }}>
        <DataLossBar />
      </FileContextValue.Provider>
    </SheetsContext.Provider>,
  );
  return store;
}

describe('DataLossBar', () => {
  it('shows after saving as CSV, until closed', () => {
    const store = setup();
    expect(screen.queryByRole('status', { name: 'Possible data loss' })).toBeNull();
    act(() => fileNotices(store).getState().saved('csv'));
    expect(screen.getByRole('status', { name: 'Possible data loss' }).textContent).toContain(
      'comma-delimited (.csv)',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('status', { name: 'Possible data loss' })).toBeNull();
  });

  it('stops warning when told not to show again', () => {
    useSheetsOptions.setState({ csvWarning: true });
    const store = setup();
    act(() => fileNotices(store).getState().saved('tsv'));
    fireEvent.click(screen.getByRole('button', { name: 'Don’t show again' }));
    expect(useSheetsOptions.getState().csvWarning).toBe(false);
    expect(screen.queryByRole('status', { name: 'Possible data loss' })).toBeNull();
  });
});
