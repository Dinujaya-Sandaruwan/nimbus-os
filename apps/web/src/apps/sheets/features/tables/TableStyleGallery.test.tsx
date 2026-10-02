import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TableStyleGallery } from './TableStyleGallery';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const commands = () => ({ onNewTableStyle: vi.fn(), onNewPivotTableStyle: vi.fn() });

describe('TableStyleGallery', () => {
  it('lists Light, Medium and Dark styles, then the new-style commands', () => {
    const onPick = vi.fn();
    const more = commands();
    render(<TableStyleGallery onPick={onPick} {...more} />);
    const sections = screen.getAllByRole('region');
    expect(sections.map((section) => section.getAttribute('aria-label'))).toEqual([
      'Light',
      'Medium',
      'Dark',
    ]);
    expect(within(sections[1]!).getAllByRole('button')).toHaveLength(28);
    expect(screen.queryByRole('button', { name: 'None' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Medium 9' }));
    expect(onPick).toHaveBeenCalledWith('TableStyleMedium9');
    fireEvent.click(screen.getByRole('button', { name: 'New Table Style…' }));
    fireEvent.click(screen.getByRole('button', { name: 'New PivotTable Style…' }));
    expect(more.onNewTableStyle).toHaveBeenCalled();
    expect(more.onNewPivotTableStyle).toHaveBeenCalled();
  });

  it("marks a table's style and offers None and Clear", () => {
    const onPick = vi.fn();
    render(<TableStyleGallery selected="TableStyleLight9" onPick={onPick} {...commands()} />);
    expect(screen.getByRole('button', { name: 'Light 9' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onPick).toHaveBeenCalledWith(null);
    expect(screen.getByRole('button', { name: 'None' })).toBeTruthy();
  });

  it('spins on the picked style while it applies, ignoring other picks', async () => {
    vi.useFakeTimers();
    let finish: () => void = () => undefined;
    const onPick = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<TableStyleGallery onPick={onPick} {...commands()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dark 1' }));
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(within(screen.getByTitle('Dark 1')).getByRole('status')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dark 2' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
