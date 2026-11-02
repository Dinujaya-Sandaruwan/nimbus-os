import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Chart } from '../../shared/model/charts';
import { SelectDataDialog } from './SelectDataDialog';
import { testChart } from './testChart';

afterEach(cleanup);

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
  ['Q3', 30, 9],
];

function open() {
  const { workbook, chart } = testChart('clustered-column', SALES);
  const onOk = vi.fn<(chart: Chart) => void>();
  render(
    <SelectDataDialog
      workbook={workbook}
      chart={chart}
      sheet="Sheet1"
      onOk={onOk}
      onCancel={() => undefined}
    />,
  );
  return onOk;
}

const ok = () => fireEvent.click(screen.getAllByRole('button', { name: 'OK' })[0]!);

describe('SelectDataDialog', () => {
  it('lists the series and category labels', () => {
    open();
    expect(screen.getByRole('textbox', { name: 'Chart data range:' })).toHaveProperty(
      'value',
      '=Sheet1!$A$1:$C$4',
    );
    const series = screen.getByRole('listbox', { name: 'Series' });
    expect(series.textContent).toBe('NorthSouth');
    expect(screen.getByRole('listbox', { name: 'Category labels' }).textContent).toBe('Q1Q2Q3');
  });

  it('switches rows and columns and removes a series', () => {
    const onOk = open();
    fireEvent.click(screen.getByRole('button', { name: 'Switch Row/Column' }));
    expect(screen.getByRole('listbox', { name: 'Series' }).textContent).toBe('Q1Q2Q3');
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    ok();
    expect(onOk.mock.lastCall?.[0]?.series).toHaveLength(2);
  });

  it('edits a series in its own dialog', () => {
    const onOk = open();
    fireEvent.click(screen.getByRole('option', { name: 'South' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Series' }));
    const name = screen.getByRole('textbox', { name: 'Series name:' });
    fireEvent.change(name, { target: { value: 'Southern' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'OK' })[1]!);
    expect(screen.getByRole('listbox', { name: 'Series' }).textContent).toBe('NorthSouthern');
    ok();
    expect(onOk.mock.lastCall?.[0]?.series[1]?.name).toEqual({ text: 'Southern' });
  });

  it('refuses a data range that does not read', () => {
    const onOk = open();
    fireEvent.change(screen.getByRole('textbox', { name: 'Chart data range:' }), {
      target: { value: '=Nowhere!A1:B2' },
    });
    ok();
    expect(onOk).not.toHaveBeenCalled();
    expect(screen.getByText('The reference is not valid.')).toBeTruthy();
  });
});
