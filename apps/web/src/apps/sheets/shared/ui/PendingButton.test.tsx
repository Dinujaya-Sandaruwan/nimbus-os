import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PendingButton } from './PendingButton';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PendingButton', () => {
  it('ignores repeat clicks and shows a spinner while its work runs', async () => {
    vi.useFakeTimers();
    let finish: () => void = () => undefined;
    const work = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<PendingButton onClick={work}>OK</PendingButton>);
    const button = screen.getByRole('button', { name: 'OK' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(work).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('progressbar')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('progressbar')).toBeTruthy();
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(screen.queryByRole('progressbar')).toBeNull();
    fireEvent.click(button);
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('runs quick work without a spinner', () => {
    const work = vi.fn();
    render(<PendingButton onClick={work}>Apply</PendingButton>);
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(work).toHaveBeenCalledTimes(2);
  });
});
