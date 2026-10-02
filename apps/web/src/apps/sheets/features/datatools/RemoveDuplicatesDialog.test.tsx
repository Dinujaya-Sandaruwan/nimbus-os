import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createWorkbook } from '../../shared/model/workbook';

import { ExpandSelectionDialog } from './ExpandSelectionDialog';
import { RemoveDuplicatesDialog } from './RemoveDuplicatesDialog';

afterEach(cleanup);

function setup(rows: (string | number)[][]) {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0];
  if (!sheet) throw new Error('No sheet');
  rows.forEach((values, row) =>
    values.forEach((value, col) => putCell(sheet, row, col, { value })),
  );
  const onRemove = vi.fn();
  const onCancel = vi.fn();
  const range = { top: 0, left: 0, bottom: rows.length - 1, right: (rows[0]?.length ?? 1) - 1 };
  render(
    <RemoveDuplicatesDialog
      workbook={workbook}
      sheet={sheet}
      range={range}
      onRemove={onRemove}
      onCancel={onCancel}
    />,
  );
  const columns = () => within(screen.getByRole('group', { name: 'Columns' }));
  return { onRemove, onCancel, columns };
}

const ok = () => screen.getByRole('button', { name: 'OK' });

async function clickOk() {
  await act(async () => {
    fireEvent.click(ok());
    await Promise.resolve();
  });
}

describe('RemoveDuplicatesDialog', () => {
  it('lists headings when the first row looks like them, every column ticked', async () => {
    const { onRemove, columns } = setup([
      ['Name', 'Age'],
      ['Ann', 30],
      ['Bob', 40],
    ]);
    expect(screen.getByRole('checkbox', { name: 'My data has headers' })).toBeChecked();
    expect(columns().getByRole('checkbox', { name: 'Name' })).toBeChecked();
    expect(columns().getByRole('checkbox', { name: 'Age' })).toBeChecked();
    await clickOk();
    expect(onRemove).toHaveBeenCalledWith({ headers: true, columns: [0, 1] });
  });

  it('names columns by letter without headers, by heading with them', () => {
    const { columns } = setup([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(screen.getByRole('checkbox', { name: 'My data has headers' })).not.toBeChecked();
    expect(columns().getByRole('checkbox', { name: 'Column A' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'My data has headers' }));
    expect(columns().getByRole('checkbox', { name: 'a' })).toBeTruthy();
    expect(columns().getByRole('checkbox', { name: 'b' })).toBeTruthy();
  });

  it('compares only the ticked columns, and needs one to run', async () => {
    const { onRemove, columns } = setup([
      ['Name', 'Age'],
      ['Ann', 30],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Unselect All' }));
    expect(ok()).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter' });
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.click(columns().getByRole('checkbox', { name: 'Age' }));
    await clickOk();
    expect(onRemove).toHaveBeenCalledWith({ headers: true, columns: [1] });
    fireEvent.click(screen.getByRole('button', { name: 'Select All' }));
    expect(columns().getByRole('checkbox', { name: 'Name' })).toBeChecked();
  });

  it('cancels', () => {
    const { onCancel } = setup([['a'], ['b']]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('ExpandSelectionDialog', () => {
  it('expands the selection unless told to continue with it', () => {
    const onChoose = vi.fn();
    render(<ExpandSelectionDialog onChoose={onChoose} onCancel={vi.fn()} />);
    expect(screen.getByRole('radio', { name: 'Expand the selection' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Duplicates...' }));
    expect(onChoose).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Continue with the current selection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Duplicates...' }));
    expect(onChoose).toHaveBeenLastCalledWith(false);
  });
});
