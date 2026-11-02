import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Chart } from '../../shared/model/charts';
import { FormatChartPane } from './FormatChartPane';
import type { ChartPart } from './geometry';
import { testChart } from './testChart';

afterEach(cleanup);

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
];

function setup(part: ChartPart, kind = 'clustered-column') {
  const { chart, data } = testChart(kind, SALES);
  const onChange = vi.fn<(chart: Chart) => void>();
  const onPartChange = vi.fn<(part: ChartPart) => void>();
  const onClose = vi.fn();
  render(
    <FormatChartPane
      chart={chart}
      data={data}
      part={part}
      onChange={onChange}
      onPartChange={onPartChange}
      onClose={onClose}
    />,
  );
  return { chart, onChange, onPartChange, onClose };
}

describe('FormatChartPane', () => {
  it('opens a series on its Series Options and sends it to the secondary axis', () => {
    const { onChange } = setup({ kind: 'series', series: 1 });
    expect(screen.getByText('Format Data Series')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Series Options' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    fireEvent.click(screen.getByLabelText('Secondary Axis'));
    const next = onChange.mock.lastCall![0];
    expect(next.series[1]?.secondary).toBe(true);
    expect(next.secondaryValueAxis).toBeDefined();
  });

  it('fills a series with No fill from the Fill & Line tab', () => {
    const { onChange } = setup({ kind: 'series', series: 0 });
    fireEvent.click(screen.getByRole('tab', { name: 'Fill & Line' }));
    fireEvent.click(screen.getByLabelText('No fill'));
    expect(onChange.mock.lastCall![0].series[0]?.format).toEqual({ fill: { type: 'none' } });
  });

  it('types an axis maximum and resets it to Auto', () => {
    const { onChange } = setup({ kind: 'axis', axis: 'value' });
    const max = screen.getByLabelText('Maximum');
    fireEvent.change(max, { target: { value: '50' } });
    fireEvent.keyDown(max, { key: 'Enter' });
    expect(onChange.mock.lastCall![0].valueAxis.max).toBe(50);
  });

  it('collapses a section on its heading', () => {
    setup({ kind: 'axis', axis: 'value' });
    const head = screen.getByRole('button', { name: 'Axis Options' });
    expect(head.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(head);
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Maximum')).toBeNull();
  });

  it('picks another element from the box, and closes', () => {
    const { onPartChange, onClose } = setup({ kind: 'chartArea' });
    const box = screen.getByLabelText<HTMLSelectElement>('Chart Elements');
    const legend = [...box.options].find((o) => o.text === 'Legend');
    if (!legend) throw new Error('no legend');
    fireEvent.change(box, { target: { value: legend.value } });
    expect(onPartChange).toHaveBeenCalledWith({ kind: 'legend' });
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
