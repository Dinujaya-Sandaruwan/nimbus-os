import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { idbStorage } from '@/lib/idb-storage';

import { RootBoundary } from './RootBoundary';

function Bomb(): never {
  throw new Error('kaboom');
}

afterEach(() => vi.restoreAllMocks());

describe('RootBoundary', () => {
  it('passes its children through while nothing is wrong', () => {
    render(
      <RootBoundary>
        <p>desktop</p>
      </RootBoundary>,
    );
    expect(screen.getByText('desktop')).toBeTruthy();
  });

  it('shows a way back when the desktop crashes, and marks what was clicked as working', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(idbStorage, 'removeItem').mockReturnValue(new Promise(() => undefined));
    render(
      <RootBoundary>
        <Bomb />
      </RootBoundary>,
    );
    expect(screen.getByRole('alert').textContent).toContain('kaboom');
    const reset = screen.getByRole('button', { name: 'Reset settings and restart' });
    fireEvent.click(reset);
    expect(reset.className).toContain('is-pending');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Restart Nimbus' }).disabled).toBe(
      true,
    );
  });
});
