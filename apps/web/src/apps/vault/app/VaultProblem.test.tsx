// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { VaultIndex } from '../shared/data/VaultIndex';
import type { IndexSnapshot } from '../shared/types';

import { VaultProblem } from './VaultProblem';

const mkdir = vi.hoisted(() => vi.fn<(path: string) => Promise<void>>());
const stat = vi.hoisted(() => vi.fn<(path: string) => Promise<object | null>>());
const notify = vi.hoisted(() => vi.fn());

vi.mock('@/shell/window/WindowContext', () => ({
  useWindow: () => ({ startDrag: vi.fn() }),
}));
vi.mock('@/stores/notifications', () => ({ notify }));
vi.mock('@/system/fs', () => ({ fs: { home: () => '/home/ada', mkdir, stat } }));

function makeIndex() {
  const listeners = new Set<() => void>();
  const recheck = vi.fn(() => {
    for (const listener of [...listeners]) listener();
  });
  const index = {
    recheck,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as VaultIndex;
  return { index, recheck };
}

const snapshot = (status: string, error?: string) =>
  ({ status, root: '/home/ada/Documents/My Notes', error }) as unknown as IndexSnapshot;

describe('VaultProblem', () => {
  beforeEach(() => {
    mkdir.mockReset();
    stat.mockReset();
    stat.mockImplementation((path) =>
      Promise.resolve(path === '/home/ada/Documents' || path === '/home/ada' ? {} : null),
    );
    notify.mockReset();
  });
  afterEach(cleanup);

  it('makes a missing vault and looks again, so a new machine can start writing', async () => {
    mkdir.mockResolvedValue();
    const { index, recheck } = makeIndex();
    render(<VaultProblem snapshot={snapshot('missing')} index={index} onOpenVault={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toContain('~/Documents/My Notes');
    fireEvent.click(screen.getByRole('button', { name: 'Create My Notes' }));

    await waitFor(() => {
      expect(recheck).toHaveBeenCalledOnce();
    });
    expect(mkdir).toHaveBeenCalledWith('/home/ada/Documents/My Notes');
    expect(notify).not.toHaveBeenCalled();
  });

  it('opens a folder that appeared by itself rather than failing to make it', async () => {
    stat.mockResolvedValue({});
    const { index, recheck } = makeIndex();
    render(<VaultProblem snapshot={snapshot('missing')} index={index} onOpenVault={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Create My Notes' }));

    await waitFor(() => {
      expect(recheck).toHaveBeenCalledOnce();
    });
    expect(mkdir).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('makes the folders above the vault when they are missing too', async () => {
    stat.mockImplementation((path) => Promise.resolve(path === '/home/ada' ? {} : null));
    mkdir.mockResolvedValue();
    const { index, recheck } = makeIndex();
    render(<VaultProblem snapshot={snapshot('missing')} index={index} onOpenVault={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Create My Notes' }));

    await waitFor(() => {
      expect(recheck).toHaveBeenCalledOnce();
    });
    expect(mkdir.mock.calls.map(([path]) => path)).toEqual([
      '/home/ada/Documents',
      '/home/ada/Documents/My Notes',
    ]);
  });

  it('says so when the folder can not be made', async () => {
    mkdir.mockRejectedValue(new Error('Read-only'));
    const { index, recheck } = makeIndex();
    render(<VaultProblem snapshot={snapshot('missing')} index={index} onOpenVault={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Create My Notes' }));

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith(expect.objectContaining({ body: 'Read-only' }));
    });
    expect(recheck).not.toHaveBeenCalled();
  });

  it('offers no new folder for a vault that is there but can not be read', () => {
    const { index } = makeIndex();
    render(
      <VaultProblem snapshot={snapshot('error', 'Denied')} index={index} onOpenVault={vi.fn()} />,
    );

    expect(screen.queryByRole('button', { name: /^Create/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
  });
});
