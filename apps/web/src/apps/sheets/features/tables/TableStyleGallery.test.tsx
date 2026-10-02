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
    // Role queries walk every thumbnail's SVG, which is slow in jsdom; titles are cheap.
    const sections = [...document.querySelectorAll('section[aria-label]')];
    expect(sections.map((section) => section.getAttribute('aria-label'))).toEqual([
      'Light',
      'Medium',
      'Dark',
    ]);
    expect(sections[1]?.querySelectorAll('button')).toHaveLength(28);
    expect(screen.queryByTitle('None')).toBeNull();
    fireEvent.click(screen.getByTitle('Medium 9'));
    expect(onPick).toHaveBeenCalledWith('TableStyleMedium9');
    fireEvent.click(screen.getByText('New Table Style…'));
    fireEvent.click(screen.getByText('New PivotTable Style…'));
    expect(more.onNewTableStyle).toHaveBeenCalled();
    expect(more.onNewPivotTableStyle).toHaveBeenCalled();
  });

  it("marks a table's style and offers None and Clear", () => {
    const onPick = vi.fn();
    render(<TableStyleGallery selected="TableStyleLight9" onPick={onPick} {...commands()} />);
    expect(screen.getByTitle('Light 9').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByText('Clear'));
    expect(onPick).toHaveBeenCalledWith(null);
    expect(screen.getByTitle('None')).toBeTruthy();
  });

  it('spins on the picked style while it applies, ignoring other picks', async () => {
    vi.useFakeTimers();
    let finish: () => void = () => undefined;
    const onPick = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<TableStyleGallery onPick={onPick} {...commands()} />);
    fireEvent.click(screen.getByTitle('Dark 1'));
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(within(screen.getByTitle('Dark 1')).getByRole('status')).toBeTruthy();
    fireEvent.click(screen.getByTitle('Dark 2'));
    expect(onPick).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(document.querySelector('[role="status"]')).toBeNull();
  });
});
