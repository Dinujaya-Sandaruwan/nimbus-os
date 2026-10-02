import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PendingButton } from './PendingButton';
import { SPINNER_DELAY, usePendingAction } from './usePendingAction';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Harness({ action }: { action: () => unknown }) {
  const { run, pending, spinning } = usePendingAction(action);
  return <PendingButton label="OK" pending={pending} spinning={spinning} onClick={run} />;
}

describe('PendingButton', () => {
  it('ignores repeat clicks and shows a spinner only once the work is slow', async () => {
    vi.useFakeTimers();
    let finish: () => void = () => undefined;
    const action = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(<Harness action={action} />);
    const button = screen.getByRole('button', { name: 'OK' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(action).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
    expect(screen.queryByLabelText('Working')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(SPINNER_DELAY);
    });
    expect(screen.getByLabelText('Working')).toBeTruthy();
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(screen.queryByLabelText('Working')).toBeNull();
    expect(button).toBeEnabled();
  });

  it('settles at once for work that is done when it returns', async () => {
    const action = vi.fn();
    render(<Harness action={action} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'OK' }));
      await Promise.resolve();
    });
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'OK' })).toBeEnabled();
  });
});
