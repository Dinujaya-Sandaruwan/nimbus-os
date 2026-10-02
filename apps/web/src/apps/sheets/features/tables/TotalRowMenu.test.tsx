import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TotalRowMenu } from './TotalRowMenu';

beforeEach(() => {
  // The menu drops down in a Popover, which jsdom has no ResizeObserver for.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup(onPick = vi.fn()) {
  const anchor = document.createElement('button');
  document.body.append(anchor);
  const props = {
    anchor,
    current: 'sum' as const,
    onPick,
    onMoreFunctions: vi.fn(),
    onClose: vi.fn(),
  };
  render(<TotalRowMenu {...props} />);
  return props;
}

describe('TotalRowMenu', () => {
  it("lists Excel's functions, ticking the cell's own", () => {
    const props = setup();
    const items = screen.getAllByRole('menuitemradio');
    expect(items.map((item) => item.textContent)).toEqual([
      'None',
      'Average',
      'Count',
      'Count Numbers',
      'Max',
      'Min',
      'Sum',
      'StdDev',
      'Var',
    ]);
    expect(screen.getByRole('menuitemradio', { name: 'Sum' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(document.activeElement?.textContent).toBe('Sum');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Count Numbers' }));
    expect(props.onPick).toHaveBeenCalledWith('countNums');
    expect(props.onClose).toHaveBeenCalled();
  });

  it('picks None and opens More Functions…', () => {
    const props = setup();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'None' }));
    expect(props.onPick).toHaveBeenCalledWith(null);
    fireEvent.click(screen.getByRole('menuitem', { name: 'More Functions…' }));
    expect(props.onMoreFunctions).toHaveBeenCalled();
  });

  it('spins on a slow pick and ignores others meanwhile', async () => {
    vi.useFakeTimers();
    let finish: () => void = () => undefined;
    const props = setup(vi.fn(() => new Promise<void>((resolve) => (finish = resolve))));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Max' }));
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByRole('status')).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Min/ }));
    expect(props.onPick).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(props.onClose).toHaveBeenCalled();
  });
});
