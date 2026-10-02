import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import type { SortState } from '../../shared/model/sort';

import { NO_KEY_MESSAGE, duplicateMessage, type SortKey } from './levels';
import { SortDialog, type SortDialogProps } from './SortDialog';

afterEach(cleanup);

const range = { top: 0, left: 0, bottom: 3, right: 1 };

function setup(props: Partial<SortDialogProps> = {}) {
  const onSort = vi.fn<(state: SortState) => unknown>();
  const onCustomListsChange = vi.fn();
  const keysFor = (header: boolean, byColumns: boolean): SortKey[] =>
    byColumns
      ? [0, 1, 2, 3].map((line) => ({ line, name: `Row ${line + 1}`, kind: 'text' }))
      : [
          { line: 0, name: header ? 'Name' : 'Column A', kind: 'text' },
          { line: 1, name: header ? 'Score' : 'Column B', kind: 'number' },
        ];
  render(
    <SortDialog
      range={range}
      header
      keysFor={keysFor}
      colorsFor={(_line, sortOn) => (sortOn === 'cellColor' ? ['#FF0000', null] : [null])}
      theme={OFFICE_THEME}
      customLists={[]}
      onCustomListsChange={onCustomListsChange}
      onSort={onSort}
      onCancel={vi.fn()}
      {...props}
    />,
  );
  return { onSort, onCustomListsChange };
}

const levels = () => screen.getAllByRole('group', { name: /^(Sort|Then) by$/ });
const level = (i: number) => {
  const found = levels()[i];
  if (!found) throw new Error(`no level ${i}`);
  return found;
};
const pick = (i: number, label: string, value: string) =>
  fireEvent.change(within(level(i)).getByLabelText(label), { target: { value } });
const options = (i: number, label: string) =>
  [...within(level(i)).getByLabelText<HTMLSelectElement>(label).options].map((o) => o.text);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('SortDialog', () => {
  it('needs a column, then sorts the data under the header by it', () => {
    const { onSort } = setup();
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(NO_KEY_MESSAGE);
    expect(onSort).not.toHaveBeenCalled();
    expect(options(0, 'Column')).toEqual(['', 'Name', 'Score']);
    pick(0, 'Column', '1');
    expect(options(0, 'Order')).toEqual([
      'Smallest to Largest',
      'Largest to Smallest',
      'Custom List…',
    ]);
    pick(0, 'Order', 'desc');
    click('OK');
    expect(onSort).toHaveBeenCalledWith({
      range: { top: 1, left: 0, bottom: 3, right: 1 },
      byColumns: false,
      caseSensitive: false,
      conditions: [
        { ref: { top: 1, left: 1, bottom: 3, right: 1 }, descending: true, sortBy: 'value' },
      ],
    });
  });

  it('refuses a column sorted by values twice', () => {
    const { onSort } = setup();
    pick(0, 'Column', '0');
    click('Copy Level');
    expect(levels()).toHaveLength(2);
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(duplicateMessage('Name'));
    pick(1, 'Column', '1');
    click('OK');
    expect(onSort).toHaveBeenCalledTimes(1);
  });

  it('adds, moves and deletes levels', () => {
    setup();
    pick(0, 'Column', '0');
    click('Add Level');
    pick(1, 'Column', '1');
    click('Move Up');
    expect(within(level(0)).getByLabelText<HTMLSelectElement>('Column').value).toBe('1');
    expect(level(0).getAttribute('aria-label')).toBe('Sort by');
    click('Delete Level');
    expect(levels()).toHaveLength(1);
    expect(within(level(0)).getByLabelText<HTMLSelectElement>('Column').value).toBe('0');
  });

  it('names columns by letter without headers', () => {
    const { onSort } = setup();
    fireEvent.click(screen.getByLabelText('My data has headers'));
    expect(options(0, 'Column')).toEqual(['', 'Column A', 'Column B']);
    pick(0, 'Column', '0');
    click('OK');
    expect(onSort.mock.calls[0]?.[0].range).toEqual(range);
  });

  it('puts a cell colour on the bottom, starting on the first colour in the column', () => {
    const { onSort } = setup();
    pick(0, 'Column', '0');
    pick(0, 'Sort On', 'cellColor');
    expect(options(0, 'Cell Color')).toEqual(['Red', 'No Cell Color']);
    pick(0, 'Position', 'bottom');
    click('OK');
    expect(onSort.mock.calls[0]?.[0].conditions[0]).toMatchObject({
      sortBy: 'cellColor',
      color: '#FF0000',
      descending: true,
    });
  });

  it('sorts by a custom list picked in Custom Lists', () => {
    const { onSort } = setup();
    pick(0, 'Column', '0');
    pick(0, 'Order', 'custom');
    const lists = screen.getByRole('dialog', { name: 'Custom Lists' });
    fireEvent.change(within(lists).getByLabelText('Custom lists:'), { target: { value: '0' } });
    fireEvent.click(within(lists).getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog', { name: 'Custom Lists' })).toBeNull();
    expect(within(level(0)).getByLabelText<HTMLSelectElement>('Order').value).toBe('list');
    click('OK');
    expect(onSort.mock.calls[0]?.[0].conditions[0]?.customList).toEqual([
      'Sun',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
    ]);
  });

  it('sorts left to right by rows from Options, without headers', () => {
    const { onSort } = setup();
    click('Options…');
    const dialog = screen.getByRole('dialog', { name: 'Sort Options' });
    fireEvent.click(within(dialog).getByLabelText('Sort left to right'));
    fireEvent.click(within(dialog).getByLabelText('Case sensitive'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    const headers = screen.getByLabelText<HTMLInputElement>('My data has headers');
    expect(headers.checked).toBe(false);
    expect(headers.disabled).toBe(true);
    pick(0, 'Row', '2');
    click('OK');
    expect(onSort.mock.calls[0]?.[0]).toMatchObject({
      byColumns: true,
      caseSensitive: true,
      range,
      conditions: [{ ref: { top: 2, left: 0, bottom: 2, right: 1 } }],
    });
  });

  it('reopens on the last sort of the same data and keeps a fixed header', () => {
    setup({
      headerFixed: true,
      initial: {
        range: { top: 1, left: 0, bottom: 3, right: 1 },
        byColumns: false,
        caseSensitive: false,
        conditions: [
          { ref: { top: 1, left: 1, bottom: 3, right: 1 }, descending: true, sortBy: 'value' },
        ],
      },
    });
    expect(within(level(0)).getByLabelText<HTMLSelectElement>('Column').value).toBe('1');
    expect(within(level(0)).getByLabelText<HTMLSelectElement>('Order').value).toBe('desc');
    expect(screen.getByLabelText<HTMLInputElement>('My data has headers').disabled).toBe(true);
  });
});
