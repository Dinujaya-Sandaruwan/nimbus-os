import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChartFrame } from './ChartFrame';
import { dragRect } from '../../shared/grid/floating';
import { testChart } from './testChart';

afterEach(cleanup);
// jsdom has no pointer capture.
Element.prototype.setPointerCapture = () => undefined;

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
];
const RECT = { x: 100, y: 50, width: 480, height: 288 };

function setup(active = true, part: Parameters<typeof ChartFrame>[0]['part'] = null) {
  const { chart, data } = testChart('clustered-column', SALES);
  const props = {
    onActivate: vi.fn(),
    onPartChange: vi.fn(),
    onRectChange: vi.fn(),
    onChange: vi.fn(),
    onDelete: vi.fn(),
  };
  const view = render(
    <ChartFrame chart={chart} data={data} rect={RECT} active={active} part={part} {...props} />,
  );
  return { ...props, ...view, chart };
}

describe('ChartFrame', () => {
  it('selects the chart on a first click and a series on the next', () => {
    const first = setup(false);
    const column = first.container.querySelector('rect[clip-path]');
    if (!column) throw new Error('no column');
    fireEvent.pointerDown(column, { button: 0 });
    expect(first.onActivate).toHaveBeenCalled();
    cleanup();
    const second = setup(true);
    const again = second.container.querySelector('rect[clip-path]');
    if (!again) throw new Error('no column');
    fireEvent.pointerDown(again, { button: 0 });
    expect(second.onPartChange).toHaveBeenCalledWith({ kind: 'series', series: 0 });
  });

  it('moves the chart by a drag', () => {
    const { onRectChange } = setup();
    const frame = screen.getByRole('figure', { name: 'Chart 1' });
    fireEvent.pointerDown(frame, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(frame, { clientX: 30, clientY: 25, pointerId: 1 });
    fireEvent.pointerUp(frame, { pointerId: 1 });
    expect(onRectChange).toHaveBeenCalledWith({ ...RECT, x: 120, y: 65 });
  });

  it('deletes the selected element, or the chart when nothing within is selected', () => {
    const titled = setup(true, { kind: 'legend' });
    fireEvent.keyDown(screen.getByRole('figure'), { key: 'Delete' });
    expect(titled.onChange.mock.lastCall?.[0]).toMatchObject({ legend: null });
    cleanup();
    const whole = setup(true, null);
    fireEvent.keyDown(screen.getByRole('figure'), { key: 'Delete' });
    expect(whole.onDelete).toHaveBeenCalled();
  });

  it('opens the Chart Elements fly-out from its side button', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Chart Elements' }));
    expect(screen.getByRole('menu', { name: 'Chart Elements' })).toBeTruthy();
  });
});

describe('dragRect', () => {
  it('sizes from a corner, keeping the shape with Shift', () => {
    const start = { x: 0, y: 0, width: 200, height: 100 };
    expect(dragRect(start, 'nw', 50, 10)).toEqual({ x: 50, y: 10, width: 150, height: 90 });
    expect(dragRect(start, 'se', 100, 0, true)).toEqual({ x: 0, y: 0, width: 300, height: 150 });
    expect(dragRect(start, 'e', -500, 0).width).toBe(20);
  });
});
