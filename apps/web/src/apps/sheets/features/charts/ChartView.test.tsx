import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChartView } from './ChartView';
import { markerPath } from './geometry/shapes';
import { testChart } from './testChart';

afterEach(cleanup);

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
];

describe('ChartView', () => {
  it('draws a column chart and shows Excel’s tip over a column', () => {
    const { chart, data } = testChart('clustered-column', SALES);
    const { container } = render(<ChartView chart={chart} data={data} width={480} height={288} />);
    const svg = screen.getByRole('img', { name: 'Chart 1' });
    expect(svg.getAttribute('viewBox')).toBe('0 0 480 288');
    expect(container.textContent).toContain('Q2');
    const column = container.querySelector('rect[clip-path]');
    if (!column) throw new Error('no column');
    fireEvent.pointerMove(column, { clientX: 50, clientY: 60 });
    expect(screen.getByRole('tooltip').textContent).toBe('Series "North" Point "Q1"Value: 10');
    fireEvent.pointerLeave(svg);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('reports the clicked part and outlines the selection', () => {
    const { chart, data } = testChart('clustered-column', SALES);
    const onPartClick = vi.fn();
    const { container, rerender } = render(
      <ChartView chart={chart} data={data} width={480} height={288} onPartClick={onPartClick} />,
    );
    const column = container.querySelector('rect[clip-path]');
    if (!column) throw new Error('no column');
    fireEvent.pointerDown(column, { button: 0 });
    expect(onPartClick).toHaveBeenCalledWith({ kind: 'series', series: 0, point: 0 });
    rerender(
      <ChartView
        chart={chart}
        data={data}
        width={480}
        height={288}
        selected={{ kind: 'series', series: 0 }}
      />,
    );
    // Four handles on each of North's two columns.
    expect(container.querySelectorAll('circle')).toHaveLength(8);
  });

  it('writes a trendline equation with a superscript power', () => {
    const { chart, data } = testChart(
      'scatter',
      [
        ['x', 'y'],
        [1, 1],
        [2, 4],
        [3, 9],
      ],
      (c) => ({
        ...c,
        series: c.series.map((s) => ({
          ...s,
          trendlines: [{ type: 'polynomial', order: 2, displayEquation: true }],
        })),
      }),
    );
    const { container } = render(<ChartView chart={chart} data={data} width={480} height={288} />);
    const sup = [...container.querySelectorAll('tspan[font-size]')].map((t) => t.textContent);
    expect(sup).toContain('2');
    expect(container.textContent).toContain('y = x');
  });

  it('ignores the pointer in a preview', () => {
    const { chart, data } = testChart(
      'pie',
      SALES.map((row) => row.slice(0, 2)),
    );
    const onPartClick = vi.fn();
    const { container } = render(
      <ChartView
        chart={chart}
        data={data}
        width={200}
        height={150}
        onPartClick={onPartClick}
        preview
      />,
    );
    const slice = container.querySelector('path[clip-path], path');
    if (!slice) throw new Error('no slice');
    fireEvent.pointerDown(slice, { button: 0 });
    expect(onPartClick).not.toHaveBeenCalled();
  });
});

describe('markerPath', () => {
  it('draws each symbol about its centre', () => {
    expect(markerPath('square', 10, 10, 4)).toBe('M8,8h4v4h-4Z');
    expect(markerPath('diamond', 10, 10, 4)).toBe('M10,8L12,10L10,12L8,10Z');
    expect(markerPath('star', 0, 0, 2)).toContain('M0,-1v2');
  });
});
