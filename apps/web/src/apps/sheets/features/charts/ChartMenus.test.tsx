import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Chart } from '../../shared/model/charts';
import { ChartElementsMenu } from './ChartElementsMenu';
import { ChartStylesMenu } from './ChartStylesMenu';
import { elementOptions, labelPositionsFor } from './elementOptions';
import { testChart } from './testChart';

afterEach(cleanup);

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
];

const lastChart = (fn: ReturnType<typeof vi.fn>) => fn.mock.lastCall?.[0] as Chart;

describe('Chart Elements fly-out', () => {
  it('ticks the elements a chart shows and turns one off', () => {
    const { chart } = testChart('clustered-column', SALES);
    const onChange = vi.fn();
    render(<ChartElementsMenu chart={chart} onChange={onChange} />);
    const legend = screen.getByRole('menuitemcheckbox', { name: 'Legend' });
    expect(legend.getAttribute('aria-checked')).toBe('true');
    const labels = screen.getByRole('menuitemcheckbox', { name: 'Data Labels' });
    expect(labels.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(legend);
    expect(lastChart(onChange).legend).toBeNull();
  });

  it('previews an element while the pointer is over it, and offers its choices', () => {
    const { chart } = testChart('clustered-column', SALES);
    const onChange = vi.fn();
    const onPreview = vi.fn();
    const onMoreOptions = vi.fn();
    render(
      <ChartElementsMenu
        chart={chart}
        onChange={onChange}
        onPreview={onPreview}
        onMoreOptions={onMoreOptions}
      />,
    );
    const row = screen.getByRole('menuitemcheckbox', { name: 'Data Labels' }).closest('div');
    if (!row) throw new Error('no row');
    fireEvent.pointerEnter(row);
    expect(lastChart(onPreview).dataLabels?.showValue).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Data Labels options' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Inside Base' }));
    expect(lastChart(onChange).dataLabels?.position).toBe('insideBase');
    fireEvent.click(screen.getByRole('menuitem', { name: 'More Options...' }));
    expect(onMoreOptions).toHaveBeenCalledWith('dataLabels');
  });
});

describe('element options', () => {
  it('names gridlines by the way they run', () => {
    const { chart } = testChart('clustered-column', SALES);
    expect(elementOptions(chart, 'gridlines').map((o) => [o.label, o.on])).toEqual([
      ['Primary Major Horizontal', true],
      ['Primary Major Vertical', false],
      ['Primary Minor Horizontal', false],
      ['Primary Minor Vertical', false],
    ]);
    const bars = testChart('clustered-bar', SALES).chart;
    expect(elementOptions(bars, 'gridlines')[0]?.label).toBe('Primary Major Vertical');
  });

  it('offers the label positions a chart type has', () => {
    const pie = testChart(
      'pie',
      SALES.map((r) => r.slice(0, 2)),
    ).chart;
    expect(labelPositionsFor(pie).map(([p]) => p)).toEqual([
      'center',
      'insideEnd',
      'outsideEnd',
      'bestFit',
    ]);
  });

  it('adds a linear forecast two periods on', () => {
    const { chart } = testChart('clustered-column', SALES);
    const forecast = elementOptions(chart, 'trendline').find((o) => o.label === 'Linear Forecast');
    const next = forecast?.apply(chart);
    expect(next?.series[0]?.trendlines).toEqual([{ type: 'linear', forward: 2 }]);
  });
});

describe('Chart Styles fly-out', () => {
  it('applies a style and a colour scheme', () => {
    const { chart, data } = testChart('clustered-column', SALES);
    const onChange = vi.fn();
    render(<ChartStylesMenu chart={chart} data={data} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Style 1' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Style 3' }));
    expect(lastChart(onChange).style).toBe(3);
    fireEvent.click(screen.getByRole('tab', { name: 'Color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Monochromatic Palette 2' }));
    expect(lastChart(onChange).colors).toBe('monochromatic2');
  });
});
