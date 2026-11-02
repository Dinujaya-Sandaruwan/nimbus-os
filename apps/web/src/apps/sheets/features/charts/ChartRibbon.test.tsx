import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Chart } from '../../shared/model/charts';
import { ChartDesignGroups, ChartFormatGroups } from './ChartRibbon';
import type { ChartPart } from './geometry';
import { testChart } from './testChart';

afterEach(cleanup);
// jsdom has no ResizeObserver, which ribbon popovers place themselves with.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
];

describe('ChartDesignGroups', () => {
  it('applies a quick layout and hands the data buttons to the caller', () => {
    const { chart, data } = testChart('clustered-column', SALES);
    const onChange = vi.fn<(chart: Chart) => void>();
    const onSwitch = vi.fn();
    const onSelectData = vi.fn();
    const onChangeType = vi.fn();
    render(
      <ChartDesignGroups
        chart={chart}
        data={data}
        onChange={onChange}
        canSwitch
        onSwitchRowColumn={onSwitch}
        onSelectData={onSelectData}
        onChangeType={onChangeType}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Quick Layout' }));
    fireEvent.click(screen.getByRole('button', { name: 'Layout 2' }));
    expect(onChange).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Switch Row/Column' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select Data' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change Chart Type' }));
    expect(onSwitch).toHaveBeenCalled();
    expect(onSelectData).toHaveBeenCalled();
    expect(onChangeType).toHaveBeenCalled();
  });

  it('applies a chart style from the gallery', () => {
    const { chart, data } = testChart('clustered-column', SALES);
    const onChange = vi.fn<(chart: Chart) => void>();
    render(
      <ChartDesignGroups
        chart={chart}
        data={data}
        onChange={onChange}
        canSwitch={false}
        onSwitchRowColumn={vi.fn()}
        onSelectData={vi.fn()}
        onChangeType={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Switch Row/Column' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Chart Styles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Style 3' }));
    expect(onChange.mock.lastCall![0].style).toBe(3);
  });
});

describe('ChartFormatGroups', () => {
  function setup(part: ChartPart | null) {
    const { chart, data } = testChart('clustered-column', SALES);
    const onChange = vi.fn<(chart: Chart) => void>();
    const onPartChange = vi.fn<(part: ChartPart) => void>();
    const onFormatSelection = vi.fn<(part: ChartPart) => void>();
    const onSize = vi.fn<(size: { width: number; height: number }) => void>();
    render(
      <ChartFormatGroups
        chart={chart}
        data={data}
        part={part}
        onChange={onChange}
        onPartChange={onPartChange}
        onFormatSelection={onFormatSelection}
        size={{ width: 480, height: 288 }}
        onSize={onSize}
      />,
    );
    return { onChange, onPartChange, onFormatSelection, onSize };
  }

  it('formats the chart area when nothing inside is selected', () => {
    const { onFormatSelection } = setup(null);
    expect(
      screen.getByLabelText<HTMLSelectElement>('Chart Elements').selectedOptions[0]?.text,
    ).toBe('Chart Area');
    fireEvent.click(screen.getByRole('button', { name: 'Format Selection' }));
    expect(onFormatSelection).toHaveBeenCalledWith({ kind: 'chartArea' });
  });

  it('turns off a line part outline and offers no fill for it', () => {
    const { onChange } = setup({ kind: 'axis', axis: 'value' });
    expect(screen.getByRole('button', { name: 'Shape Fill' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Shape Outline' }));
    fireEvent.click(screen.getByText('No Outline'));
    expect(onChange.mock.lastCall![0].valueAxis.line).toEqual({ none: true });
  });

  it('sizes the chart in inches', () => {
    const { onSize } = setup(null);
    const height = screen.getByLabelText('Shape Height');
    expect((height as HTMLInputElement).value).toBe('3"');
    fireEvent.change(height, { target: { value: '4' } });
    expect(onSize).toHaveBeenCalledWith({ width: 480, height: 384 });
  });
});
