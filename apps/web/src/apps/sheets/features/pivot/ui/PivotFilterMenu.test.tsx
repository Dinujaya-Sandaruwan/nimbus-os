import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PivotTable } from '../../../shared/model/pivot';
import { salesCache, salesTable, sumOf } from '../testData';
import { PivotFilterDialog } from './PivotFilterDialog';
import { PivotFilterMenu } from './PivotFilterMenu';

afterEach(cleanup);

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    disconnect = vi.fn();
  },
);

const settle = (check: () => void) => waitFor(check, { timeout: 5000 });

function menu(table = salesTable({ rows: [0], data: [sumOf(3, 'Sum of Sales')] })) {
  const onChange = vi.fn<(table: PivotTable) => void>();
  const onClose = vi.fn();
  const anchor = document.createElement('button');
  document.body.append(anchor);
  render(
    <PivotFilterMenu
      cache={salesCache()}
      table={table}
      field={0}
      anchor={anchor}
      onChange={onChange}
      onClose={onClose}
    />,
  );
  return { onChange, onClose };
}

describe('PivotFilterMenu', () => {
  it('unticks items and keeps them hidden on OK', async () => {
    const { onChange, onClose } = menu();
    expect(screen.getAllByRole('checkbox').map((c) => c.parentElement?.textContent)).toEqual([
      '(Select All)',
      'East',
      'North',
      'West',
    ]);
    fireEvent.click(screen.getByLabelText('West'));
    expect(screen.getByLabelText('(Select All)')).toHaveProperty('indeterminate', true);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(onChange.mock.calls[0]?.[0].fields[0]?.hidden).toEqual(['West']);
  });

  it('keeps only the matches of a search', async () => {
    const { onChange } = menu();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'st' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onChange.mock.calls[0]?.[0].fields[0]?.hidden).toEqual(['North']);
    });
  });

  it('sorts Z to A', async () => {
    const { onChange } = menu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sort Z to A' }));
    await settle(() => {
      expect(onChange.mock.calls[0]?.[0].fields[0]?.sort).toBe('descending');
    });
  });

  it('opens a label filter from its submenu and applies it', async () => {
    const { onChange } = menu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Label Filters' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Begins With...' }));
    expect(screen.getByRole('dialog', { name: 'Label Filter (Region)' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'E' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onChange.mock.calls[0]?.[0].filters).toEqual([
        { field: 0, type: 'captionBeginsWith', value1: 'E' },
      ]);
    });
  });

  it('picks one item of a filter field', async () => {
    const { onChange } = menu(salesTable({ pages: [0], data: [sumOf(3, 'Sum of Sales')] }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'North' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onChange.mock.calls[0]?.[0].fields[0]?.pageItem).toBe('North');
    });
  });
});

describe('PivotFilterDialog', () => {
  it('makes a value filter between two numbers', async () => {
    const onOk = vi.fn();
    render(
      <PivotFilterDialog
        cache={salesCache()}
        table={salesTable({ rows: [0], data: [sumOf(3, 'Sum of Sales')] })}
        field={0}
        type="valueBetween"
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith({
        field: 0,
        type: 'valueBetween',
        value1: 5,
        value2: 30,
        dataField: 0,
      });
    });
  });

  it('makes a Bottom 3 percent filter', async () => {
    const onOk = vi.fn();
    render(
      <PivotFilterDialog
        cache={salesCache()}
        table={salesTable({ rows: [0], data: [sumOf(3, 'Sum of Sales')] })}
        field={0}
        type="count"
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Top 10 Filter (Region)' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'bottom' } });
    fireEvent.change(screen.getByLabelText('Number'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Of'), { target: { value: 'percent' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith({
        field: 0,
        type: 'percent',
        value1: 3,
        dataField: 0,
        top: false,
      });
    });
  });
});
