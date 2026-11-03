import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IconButton, PendingButton } from '.';

afterEach(cleanup);

function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

describe('PendingButton', () => {
  it('ignores repeat clicks while its work runs, and shows that it is busy', async () => {
    const work = deferred();
    const onClick = vi.fn(() => work.promise);
    render(<PendingButton onClick={onClick}>Go</PendingButton>);
    const button = screen.getByRole('button', { name: /Go/ });

    fireEvent.click(button);
    fireEvent.click(button);
    await act(async () => {
      await Promise.resolve();
    });
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toBeInTheDocument();

    await act(async () => {
      work.resolve();
      await work.promise;
    });
    expect(button).toHaveAttribute('aria-busy', 'false');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fireEvent.click(button);
    await act(async () => {
      await Promise.resolve();
    });
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('recovers after work that fails', async () => {
    const onClick = vi.fn(() => Promise.reject(new Error('no')));
    render(<IconButton aria-label="Go" onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'Go' });
    fireEvent.click(button);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(button).toHaveAttribute('aria-busy', 'false');
  });

  it('stays busy when told to from outside', () => {
    const onClick = vi.fn();
    render(
      <PendingButton busy onClick={onClick}>
        Go
      </PendingButton>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Go/ }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
