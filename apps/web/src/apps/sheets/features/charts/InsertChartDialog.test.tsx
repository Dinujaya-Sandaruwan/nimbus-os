import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Chart } from '../../shared/model/charts';
import { draftChart } from './insertChart';
import { InsertChartDialog } from './InsertChartDialog';
import { testChart } from './testChart';
import { testSheet } from './testSheet';

afterEach(cleanup);

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
  ['Q3', 30, 9],
];
const RANGE = { top: 0, left: 0, bottom: 3, right: 2 };

function insert() {
  const { workbook, sheet } = testSheet(SALES);
  const chart = draftChart(workbook, sheet, RANGE, { x: 0, y: 0 });
  const onOk = vi.fn<(chart: Chart) => void>();
  render(
    <InsertChartDialog
      workbook={workbook}
      chart={chart}
      source={{ sheet, range: RANGE }}
      onOk={onOk}
      onCancel={() => undefined}
    />,
  );
  return onOk;
}

describe('InsertChartDialog', () => {
  it('recommends charts for the data and inserts the one picked', () => {
    const onOk = insert();
    const list = screen.getByRole('listbox', { name: 'Recommended Charts' });
    expect(list.querySelectorAll('[role="option"]').length).toBeGreaterThan(2);
    fireEvent.click(screen.getByRole('option', { name: 'Stacked Column' }));
    expect(screen.getByRole('heading', { name: 'Stacked Column' })).toBeTruthy();
    expect(screen.getByText(/compare parts of a whole/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk.mock.lastCall?.[0]).toMatchObject({ type: 'column', grouping: 'stacked' });
  });

  it('lists every type under All Charts, both ways round', () => {
    const onOk = insert();
    fireEvent.click(screen.getByRole('tab', { name: 'All Charts' }));
    fireEvent.click(screen.getByRole('option', { name: /Bar/ }));
    expect(
      screen.getByRole('option', { name: 'Clustered Bar' }).getAttribute('aria-selected'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Series in rows' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk.mock.lastCall?.[0]).toMatchObject({ type: 'bar' });
    expect(onOk.mock.lastCall?.[0]?.series).toHaveLength(3);
  });

  it('sets a combo’s series types in its table', () => {
    const onOk = insert();
    fireEvent.click(screen.getByRole('tab', { name: 'All Charts' }));
    fireEvent.click(screen.getByRole('option', { name: /Combo/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Secondary axis for South' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk.mock.lastCall?.[0]?.series[1]).toMatchObject({ type: 'line', secondary: true });
  });

  it('opens Change Chart Type at the chart’s own type', () => {
    const { workbook, chart } = testChart('stacked-area', SALES);
    render(
      <InsertChartDialog
        workbook={workbook}
        chart={chart}
        mode="change"
        onOk={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByText('Change Chart Type')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Stacked Area' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});
